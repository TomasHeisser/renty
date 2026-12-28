import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { ejemplo, REGLAS, vacio } from '../src/almacen/ejemplo.ts'
import {
  type BoletaCompleta,
  diasConContrato,
  repartirEntreInquilinos,
} from '../src/dominio/boletas.ts'
import { cargar, cobrar, corregir, pagar } from '../src/dominio/cobros.ts'
import { alquileresDe, aplicar } from '../src/dominio/contratos.ts'
import { esperadoHoy, mesDeCaja, separarPasaje } from '../src/dominio/cuentas.ts'
import { type Fecha, fechaDeDia, mesDe, sumarDias } from '../src/dominio/fechas.ts'
import { pesos } from '../src/dominio/plata.ts'
import { repartirGas } from '../src/dominio/reparto.ts'
import { normalizarTelefono } from '../src/dominio/telefono.ts'
import type { Cambio, Contrato, Datos, Movimiento, Ocupacion, Plan } from '../src/dominio/tipos.ts'

/** Azar repetible: si algo falla, la semilla lo vuelve a mostrar. */
function azar(semilla: number) {
  let s = semilla
  const n = () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
  return {
    n,
    entre: (a: number, b: number) => a + Math.floor(n() * (b - a + 1)),
    uno: <T>(lista: readonly T[]) => lista[Math.floor(n() * lista.length)] as T,
    si: (p: number) => n() < p,
  }
}
type Azar = ReturnType<typeof azar>

const HOY = '2026-12-20'
const PERSONAS = ['Marta Ríos', 'Pablo Sosa', 'Inmobiliaria']

/** Lo que importa de una fila, para comparar sin mirar los ids nuevos. */
const huella = (f: Record<string, unknown>) =>
  JSON.stringify([
    f.fecha,
    f.periodo,
    f.unidad,
    f.persona,
    f.categoria,
    f.concepto,
    f.tipo,
    Math.round(Number(f.monto) * 100),
    f.estado,
    f.cuenta || '',
    f.parteDe || '',
    f.cuenta === 'Mixto' ? Math.round(Number(f.efectivoMixto) * 100) : 0,
  ])
const deRenty = (movs: Movimiento[]) =>
  movs
    .map((m) => huella({ ...m, monto: m.monto / 100, efectivoMixto: (m.efectivoMixto ?? 0) / 100 }))
    .sort()
const ajustesDe = (cambios: Cambio[]) =>
  cambios
    .flatMap((c) => (c.en === 'ajustes' && c.dato ? [c.dato] : []))
    .map((a) => `${a.fecha} ${a.cuenta} ${a.monto}`)
    .sort()
const intentar = <T>(hacer: () => T) => {
  try {
    return { ok: hacer() }
  } catch (e) {
    return { error: String((e as Error).message) }
  }
}

function operacion(a: Azar, datos: Datos) {
  const fecha: Fecha = fechaDeDia(
    a.entre(Date.parse('2026-11-15') / 864e5, Date.parse('2027-01-25') / 864e5),
  )
  const permitirCerrado = a.si(0.4)
  const monto = () => pesos(a.uno([1000, 5000, 20_000, 32_000, 85_000, 150_000, 300_000, 700_000]))
  const que = a.entre(1, 10)
  if (que <= 4) {
    const persona = a.uno(PERSONAS)
    const suyos = datos.movimientos.filter((m) => m.persona === persona && m.estado === 'Pendiente')
    const ids = a.si(0.5)
      ? suyos.filter((m) => m.tipo === 'Ingreso' && a.si(0.6)).map((m) => m.id)
      : null
    const posibles = suyos.filter((m) => m.tipo === 'Gasto' && a.si(0.5)).map((m) => m.id)
    const elegido = suyos.filter((m) => ids?.includes(m.id)).reduce((s, m) => s + m.monto, 0)
    const enBanco =
      ids && a.si(0.7) ? Math.floor(elegido * a.uno([0, 0.5, 1])) : a.si(0.8) ? monto() : 0
    const efectivo = ids && a.si(0.7) ? elegido - enBanco : a.si(0.4) ? monto() : 0
    const descuentos = enBanco + efectivo > 0 ? posibles : []
    const sobranteAAjuste = a.si(0.5)
    return {
      nombre: 'cobrar',
      nuevo: () =>
        cobrar(
          datos,
          {
            persona,
            ids,
            banco: enBanco,
            efectivo,
            fecha,
            descuentos,
            sobranteAAjuste,
            permitirCerrado,
          },
          HOY,
        ),
    }
  }
  const cuenta = a.uno(['Banco', 'Efectivo'] as const)
  if (que <= 6) {
    const gastos = datos.movimientos.filter((m) => m.tipo === 'Gasto' && m.estado === 'Pendiente')
    const items = gastos
      .filter(() => a.si(0.4))
      .map((m) => ({ id: m.id, ...(a.si(0.3) && { monto: m.monto + pesos(500) }) }))
    return {
      nombre: 'pagar',
      nuevo: () => pagar(datos, { items, cuenta, fecha, permitirCerrado }),
    }
  }
  if (que <= 7) {
    const tipo = a.uno(['Ingreso', 'Gasto'] as const)
    const pedido = {
      tipo,
      monto: monto(),
      concepto: 'Algo nuevo',
      categoria: tipo === 'Gasto' ? 'Auto' : 'Otros ingresos',
      unidad: 'General',
      cuenta,
    }
    a.n()
    return {
      nombre: 'cargar',
      nuevo: () => cargar(datos, { ...pedido, fecha, permitirCerrado }),
    }
  }
  const m = a.uno(datos.movimientos)
  const estado = a.uno([
    'Pendiente',
    m.tipo === 'Ingreso' ? 'Cobrado' : 'Pagado',
    m.tipo === 'Ingreso' ? 'Cobrado' : 'Pagado',
    'Anulado',
  ] as const)
  const aPendiente = estado === 'Pendiente' && m.estado !== 'Pendiente' && m.estado !== 'Anulado'
  const correccion = {
    estado,
    // Al volver a Pendiente, la pantalla manda la fecha en que vencía.
    ...(aPendiente ? { fecha: m.vencia ?? m.fecha } : a.si(0.5) && { fecha }),
    ...(a.si(0.3) && { monto: monto() }),
    cuenta: a.si(0.3) ? m.cuenta : cuenta,
  }
  return {
    nombre: `corregir ${m.id} ${JSON.stringify(correccion)}`,
    nuevo: () => {
      const r = corregir(datos, m.id, correccion, permitirCerrado)
      if (r.cerrados.length && !permitirCerrado) throw new Error('mes cerrado')
      return r
    },
  }
}

/** La app con un mes cerrado o no, según la semilla. */
function escenario(a: Azar): Datos {
  const datos = ejemplo(HOY)
  for (const m of datos.movimientos) delete m.vinculo
  if (a.si(0.3)) {
    datos.cierres[1] = {
      id: '2026-12',
      real: { banco: 0, efectivo: 0 },
      ...(a.si(0.7) && { cerradoEl: '2026-12-15' }),
    }
  }
  return datos
}

/** Un resumen corto de un resultado: si cambia algo, aunque sea un centavo, cambia. */
const marca = (dato: unknown) =>
  createHash('sha256').update(JSON.stringify(dato)).digest('hex').slice(0, 12)

const enCaja = (datos: Datos) => {
  const { banco, efectivo } = mesDeCaja({ ...datos, cierres: [] }, '2027-01').esperado
  return banco + efectivo
}

/** Lo que entró menos lo que salió, contado a mano, sin las funciones de Renty. */
function contado(datos: Datos) {
  const { fechaInicial, bancoInicial, efectivoInicial } = datos.config
  const cuenta = (fecha: Fecha) => fecha >= fechaInicial && fecha <= '2027-01-31'
  return (
    datos.movimientos
      .filter((m) => (m.estado === 'Cobrado' || m.estado === 'Pagado') && cuenta(m.fecha))
      .reduce((t, m) => t + (m.tipo === 'Ingreso' ? m.monto : -m.monto), 0) +
    datos.ajustes.filter((x) => x.mes <= '2027-01').reduce((t, x) => t + x.monto, 0) +
    bancoInicial +
    efectivoInicial
  )
}

function secuencia(semilla: number, pasos: number) {
  const a = azar(semilla)
  let datos = escenario(a)
  const resultados: unknown[] = []
  for (let i = 0; i < pasos; i++) {
    const op = operacion(a, datos)
    const { ok, error } = intentar<Plan>(op.nuevo)
    if (!ok) {
      resultados.push([op.nombre.split(' ')[0], 'no se puede'])
      expect(error, `semilla ${semilla}, paso ${i}: ${op.nombre}`).toBeTruthy()
      continue
    }
    datos = aplicar(datos, ok.cambios)
    expect(enCaja(datos), `semilla ${semilla}, paso ${i}: ${op.nombre}`).toBe(contado(datos))
    resultados.push([deRenty(datos.movimientos), ajustesDe(ok.cambios), enCaja(datos)])
  }
  return resultados
}

/** De a 50 semillas por marca, para saber por dónde buscar si una cambia. */
const porTandas = (cuantas: number, probar: (semilla: number) => unknown) =>
  Array.from({ length: cuantas / 50 }, (_, t) =>
    marca(Array.from({ length: 50 }, (_, i) => probar(t * 50 + i + 1))),
  )

// Estos resultados se compararon con los de la app anterior, uno por uno, antes de dejar de usarla. Si uno
// cambia, cambió una cuenta: hay que saber por qué antes de aceptarlo.
describe('las cuentas siguen dando lo mismo', () => {
  it('cobrar, pagar, cargar y corregir, en cualquier orden', () => {
    expect(porTandas(400, (semilla) => secuencia(semilla, 12))).toMatchSnapshot()
  })

  it('el reparto del gas', () => {
    const repartir = (semilla: number) => {
      const a = azar(semilla)
      const desde = fechaDeDia(a.entre(20758, 21200))
      const hasta = sumarDias(desde, a.entre(20, 70))
      const ocupacion: Ocupacion[] = ['Casa', 'Depto 1', 'Depto 2', 'Depto 3'].flatMap((unidad) =>
        Array.from({ length: a.entre(0, 3) }, (_, i) => ({
          id: `${unidad}${i}`,
          unidad,
          desde: sumarDias(desde, a.entre(-60, 60)),
          personas: a.entre(0, 3),
          calefactor: unidad === 'Casa' && a.si(0.3),
          notas: '',
        })),
      )
      const total = a.entre(5_000_000, 30_000_000)
      const fijo = a.si(0.9) ? a.entre(1_000_000, 4_000_000) : 0
      const pctManual = a.si(0.2)
        ? { 'Depto 1': a.entre(0, 40), 'Depto 2': a.entre(0, 40) }
        : undefined
      const nuevo = repartirGas({
        desde,
        hasta,
        total,
        fijo,
        reglas: REGLAS,
        ocupacion,
        redondeo: 100_000,
        ...(pctManual && { pctManual }),
      })
      const partes = Object.entries(nuevo.unidades)
      expect(
        partes.reduce((t, [, p]) => t + p.monto, 0),
        `semilla ${semilla}`,
      ).toBe(total)
      return partes.map(([unidad, p]) => [unidad, p.monto, p.diasOcupado, p.pctConsumo])
    }
    expect(porTandas(500, repartir)).toMatchSnapshot()
  })

  it('los días de cada inquilino y cómo se dividen la boleta', () => {
    const dividir = (semilla: number) => {
      const a = azar(semilla)
      const desde = '2026-10-26'
      const b = {
        servicio: a.uno(['Luz', 'Agua']),
        medidorDe: 'Depto 2',
        desde,
        hasta: '2026-12-26',
      }
      const contratos: Contrato[] = Array.from({ length: a.entre(1, 3) }, (_, i) => {
        const entrada = sumarDias(desde, a.entre(-80, 60))
        const salida = a.si(0.6) ? sumarDias(entrada, a.entre(0, 60)) : ''
        return {
          id: `c${i}`,
          orden: i,
          unidad: 'Depto 2',
          inquilino: `Inquilino ${i}`,
          gestiona: 'Tomás',
          entrada,
          salida,
          indice: '',
          telefono: '',
        }
      })
      // Un relevo justo el mismo día.
      if (contratos[1] && contratos[0]?.salida && a.si(0.5))
        contratos[1].entrada = contratos[0].salida
      const boleta = b as unknown as BoletaCompleta
      const dias = diasConContrato('Depto 2', boleta, contratos)
      const total = pesos(1000 * a.entre(1, 60))
      const partes = repartirEntreInquilinos('Depto 2', boleta, contratos, total, pesos(1000))
      const cobrado = partes.reduce((t, p) => t + p.monto, 0)
      expect(cobrado, `semilla ${semilla}`).toBeLessThanOrEqual(total)
      return [dias, ...partes.map((p) => [p.inquilino, p.dias, p.monto])]
    }
    expect(porTandas(500, dividir)).toMatchSnapshot()
  })

  it('los alquileres de cada mes', () => {
    const cuales = (semilla: number) => {
      const a = azar(semilla)
      const datos = ejemplo(HOY)
      for (const c of datos.contratos) {
        if (a.si(0.3)) c.salida = `2027-0${a.entre(1, 3)}-${a.entre(10, 28)}`
        if (a.si(0.2)) c.entrada = `2027-0${a.entre(1, 3)}-${a.entre(10, 28)}`
      }
      return ['2026-12', '2027-01', '2027-02', '2027-03'].map((mes) =>
        alquileresDe(datos, mes).map((x) => [
          x.contrato.inquilino,
          Boolean(x.ya),
          Boolean(x.espera),
        ]),
      )
    }
    expect(porTandas(300, cuales)).toMatchSnapshot()
  })

  it('los pasajes entre el banco y el efectivo no cambian el total', () => {
    const a = azar(7)
    const pasajes = Array.from({ length: 300 }, () => {
      const banco = a.entre(-500, 500) * 100
      const efectivo = a.entre(-500, 500) * 100
      const { pasaje, resto } = separarPasaje({ banco, efectivo })
      expect(resto.banco + resto.efectivo).toBe(banco + efectivo)
      return [pasaje?.monto ?? 0, pasaje?.desde ?? '', resto.banco, resto.efectivo]
    })
    expect(marca(pasajes)).toMatchSnapshot()
  })

  it.each([
    ['+54 9 3496 400123', '+54 9 3496 400123'],
    ['3496400123', '+54 9 3496 400123'],
    ['03496 400123', '+54 9 3496 400123'],
    ['342 5123456', '+54 9 342 5123456'],
    ['+5493425123456', '+54 9 342 5123456'],
    ['11 5555 4444', '+54 9 11 55554444'],
    ['0342-512-3456', '+54 9 342 5123456'],
    ['549 3496 400123', '+54 9 3496 400123'],
    ['400123', '400123'],
    ['', ''],
  ])('el teléfono "%s"', (escrito, queda) => {
    expect(normalizarTelefono(escrito)).toBe(queda)
  })
})

it('después de cerrar antes de fin de mes, el saldo de hoy está en el mes siguiente', () => {
  const datos = vacio()
  datos.cierres = [
    { id: '2026-11', real: { banco: pesos(100), efectivo: 0 } },
    { id: '2026-12', real: { banco: pesos(500), efectivo: pesos(20) }, cerradoEl: '2026-12-28' },
  ]
  expect(esperadoHoy(datos, '2026-12-30')).toEqual({ banco: pesos(500), efectivo: pesos(20) })
  expect(mesDe('2026-12-30')).toBe('2026-12')
})
