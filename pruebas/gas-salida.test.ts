import { describe, expect, it } from 'vitest'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { aceptar, movimientosDeBoleta } from '../src/dominio/boletas.ts'
import { cobrar } from '../src/dominio/cobros.ts'
import { alta, baja, corregirContrato } from '../src/dominio/contratos.ts'
import { sumarDias } from '../src/dominio/fechas.ts'
import { pesos } from '../src/dominio/plata.ts'
import { type Datos, type Movimiento, sumar } from '../src/dominio/tipos.ts'
import { hacer } from './ayuda.ts'

const HOY = '2027-02-10'

/** Lucía vive en el Depto 2 y ya se aceptó el gas de noviembre y diciembre, de $100.000. */
function conGas(
  salida = '',
  antesDeAceptar = (d: Datos) => d,
  servicio: 'Gas' | 'Agua' = 'Gas',
): Datos {
  const base = ejemplo(HOY)
  const boleta = base.boletas.find((b) => b.id === 'b-agua1')
  if (!boleta) throw new Error('Falta una boleta en el ejemplo')
  const d: Datos = {
    ...base,
    cierres: [],
    contratos: base.contratos.map((c) => (c.id === 'c-dos' ? { ...c, salida } : c)),
    ocupacion: [
      ...base.ocupacion.filter((o) => !['o1', 'o4'].includes(o.id)),
      {
        ...{ id: 'o9', desde: '2026-12-01', unidad: 'Casa', personas: 0 },
        ...{ calefactor: false, notas: '' },
      },
      ...(salida
        ? [
            {
              ...{ id: 'o8', desde: sumarDias(salida, 1), unidad: 'Depto 2', personas: 0 },
              ...{ calefactor: false, notas: '' },
            },
          ]
        : []),
    ],
    boletas: [
      {
        ...boleta,
        ...{
          id: 'gas',
          servicio,
          estado: 'porRevisar',
          reparto: undefined,
          cuota: '',
          notas: '',
        },
        ...{ desde: '2026-11-01', hasta: '2026-12-31', vto1: '2027-02-15', vto2: '' },
        ...{ monto1: pesos(100_000), monto2: 0, fijo: pesos(40_000) },
      },
    ],
  }
  const listo = antesDeAceptar(d)
  return hacer(listo, aceptar(listo, ['gas']))
}
const gas = (d: Datos) => {
  const r = d.boletas.find((b) => b.id === 'gas')?.reparto
  if (!r) throw new Error('Falta el reparto')
  return r
}
const deGas = (d: Datos, unidad: string) =>
  d.movimientos.filter((m) => m.concepto.startsWith('Gas ') && m.unidad === unidad)
const debe = (d: Datos, unidad: string) =>
  sumar(deGas(d, unidad), (m) => (m.estado === 'Pendiente' ? m.monto : 0)) / 100
/** Cobra esa plata, con el gas como única deuda. */
const cobrarGas = (todo: Datos, monto: number) => {
  const [m] = deGas(todo, 'Depto 2')
  if (!m) throw new Error('Falta el gas')
  const movimientos = todo.movimientos.filter((x) => x.persona !== m.persona || x === m)
  const d = { ...todo, movimientos }
  return hacer(
    d,
    cobrar(
      d,
      {
        ...{ persona: m.persona, ids: null, banco: pesos(monto), efectivo: 0 },
        ...{ fecha: HOY, descuentos: [] },
      },
      HOY,
    ),
  )
}

describe('cargar una salida cuando el gas ya se había aceptado', () => {
  it('baja lo de quien se fue, la diferencia la pone la casa y los demás siguen igual', () => {
    const antes = conGas()
    expect(gas(antes)).toMatchObject({
      cobrar: { 'Depto 1': pesos(20_000), 'Depto 2': pesos(50_000) },
      casa: pesos(30_000),
    })
    const d = hacer(antes, baja(antes, 'c-dos', '2026-11-30', HOY))
    expect(debe(d, 'Depto 2')).toBe(35_000)
    expect(deGas(d, 'Depto 1')).toEqual(deGas(antes, 'Depto 1'))
    expect(gas(d)).toMatchObject({
      gasto: pesos(100_000),
      cobrar: { 'Depto 1': pesos(20_000), 'Depto 2': pesos(35_000) },
      casa: pesos(45_000),
    })
  })

  it('si se fue antes de que empiece el consumo, no paga nada', () => {
    const antes = conGas()
    const d = hacer(antes, baja(antes, 'c-dos', '2026-10-20', HOY))
    expect(deGas(d, 'Depto 2')).toEqual([])
    expect(gas(d).cobrar).toEqual({ 'Depto 1': pesos(20_000) })
    expect(gas(d).casa).toBe(pesos(80_000))
  })

  it('si se corrige la salida, vuelve a lo de antes', () => {
    const antes = conGas()
    let d = hacer(antes, baja(antes, 'c-dos', '2026-11-30', HOY))
    const c = d.contratos.find((x) => x.id === 'c-dos')
    if (!c) throw new Error('Falta el contrato')
    d = hacer(d, corregirContrato(d, 'c-dos', { ...c, salida: '' }))
    expect(debe(d, 'Depto 2')).toBe(50_000)
    expect(gas(d)).toEqual(gas(antes))
  })

  it('si se va después de ese consumo, la boleta no cambia, aunque hayan cambiado los puntos', () => {
    const d = conGas()
    const antes = {
      ...d,
      reglas: d.reglas.map((r) => (r.concepto === 'Puntos con 1 persona' ? { ...r, valor: 9 } : r)),
    }
    const plan = baja(antes, 'c-dos', '2027-01-20', HOY)
    expect(gas(hacer(antes, plan))).toEqual(gas(antes))
  })

  it('lo cobrado entero no se toca', () => {
    const antes = cobrarGas(conGas(), 50_000)
    const d = hacer(antes, baja(antes, 'c-dos', '2026-11-30', HOY))
    expect(deGas(d, 'Depto 2')).toEqual(deGas(antes, 'Depto 2'))
    expect(gas(d)).toEqual(gas(antes))
  })

  it('si pagó una parte, baja solo el saldo', () => {
    const antes = cobrarGas(conGas(), 20_000)
    const d = hacer(antes, baja(antes, 'c-dos', '2026-11-30', HOY))
    expect(sumar(deGas(d, 'Depto 2'), (m) => m.monto)).toBe(pesos(35_000))
    expect(debe(d, 'Depto 2')).toBe(15_000)
  })

  it('respeta los porcentajes puestos a mano', () => {
    const d = conGas()
    const aMano = { 'Depto 1': 20, 'Depto 2': 50, 'Depto 3': 0 }
    const sinAceptar = {
      ...d,
      movimientos: d.movimientos.filter((m) => m.vinculo?.de !== 'boleta'),
      boletas: d.boletas.map((b) => ({ ...b, estado: 'porRevisar' as const, reparto: undefined })),
    }
    const antes = hacer(sinAceptar, aceptar(sinAceptar, ['gas'], { pctManual: { gas: aMano } }))
    const despues = hacer(antes, baja(antes, 'c-dos', '2026-11-30', HOY))
    expect(gas(despues).pctManual).toEqual(aMano)
    // El cargo fijo va por los días que estuvo; el consumo, por el porcentaje puesto.
    expect(gas(despues).cobrar['Depto 2']).toBe(pesos(35_000))
  })
})

/** Inés entra al Depto 2 y se carga recién en febrero. */
const entra = (d: Datos, entrada: string, personas = 1) =>
  hacer(
    d,
    alta(d, {
      ...{ unidad: 'Depto 2', inquilino: 'Inés Paz', telefono: '', entrada },
      ...{ monto: pesos(300_000), indice: '', personas, medioMes: false },
    }),
  )
const de = (d: Datos, persona: string, servicio = 'Gas') =>
  d.movimientos.filter((m) => m.persona === persona && m.concepto.startsWith(`${servicio} `))
const montos = (movimientos: Movimiento[]) => movimientos.map((m) => m.monto / 100)

describe('cargar una entrada cuando la boleta ya se había aceptado', () => {
  /** El Depto 2 estaba vacío todo el período. */
  const vacio = () => conGas('2026-10-28')

  it('cobra el gas de sus días, la casa paga esa parte de menos y los demás siguen igual', () => {
    const antes = vacio()
    expect(gas(antes).cobrar['Depto 2']).toBeUndefined()
    const d = entra(antes, '2026-12-01')
    const [monto = 0, ...otros] = montos(de(d, 'Inés Paz'))
    expect(otros).toEqual([])
    expect(monto).toBeGreaterThan(0)
    expect(monto).toBeLessThan(50_000)
    expect(deGas(d, 'Depto 1')).toEqual(deGas(antes, 'Depto 1'))
    expect(gas(d).cobrar['Depto 1']).toBe(gas(antes).cobrar['Depto 1'])
    expect(gas(d).cobrar['Depto 2']).toBe(pesos(monto))
    expect(gas(d).casa).toBe(gas(antes).casa - pesos(monto))
  })

  it('da lo mismo que si se hubiera cargado a tiempo', () => {
    const tarde = entra(vacio(), '2026-12-01')
    const aTiempo = conGas('2026-10-28', (d) => entra(d, '2026-12-01'))
    expect(montos(de(tarde, 'Inés Paz'))).toEqual(montos(de(aTiempo, 'Inés Paz')))
  })

  it('si entra después de ese consumo, la boleta no cambia', () => {
    const antes = vacio()
    const d = entra(antes, '2027-01-05')
    expect(gas(d)).toEqual(gas(antes))
    expect(de(d, 'Inés Paz')).toEqual([])
  })

  it('no le cambia el gas a quien estaba antes, lo haya pagado o no', () => {
    const debiendo = conGas('2026-11-30')
    for (const antes of [debiendo, cobrarGas(debiendo, debe(debiendo, 'Depto 2'))]) {
      const d = entra(antes, '2026-12-15', 2)
      expect(de(d, 'Lucía Vera')).toEqual(de(antes, 'Lucía Vera'))
      const [suyo, ...otros] = de(d, 'Inés Paz')
      expect(otros).toEqual([])
      expect(suyo).toMatchObject({ estado: 'Pendiente', unidad: 'Depto 2' })
      // Lo que paga cada uno y la casa suman la boleta.
      const { casa, cobrar, gasto } = gas(d)
      const suyos = movimientosDeBoleta(d, 'gas').filter((m) => m.tipo === 'Ingreso')
      const cobrado = sumar(suyos, (m) => m.monto)
      expect(casa + cobrado).toBe(gasto)
      expect(sumar(Object.values(cobrar), (x) => x)).toBe(cobrado)
      // Ni al corregir después la salida de quien estaba antes.
      const c = d.contratos.find((x) => x.id === 'c-dos')
      if (!c) throw new Error('Falta el contrato')
      const corregida = hacer(d, corregirContrato(d, 'c-dos', { ...c, salida: '2026-11-15' }))
      expect(de(corregida, 'Inés Paz')).toEqual([suyo])
    }
  })

  it('el agua también se le cobra si quien estaba antes ya pagó la suya', () => {
    const d = conGas('2026-11-30', undefined, 'Agua')
    const pagada = {
      ...d,
      movimientos: d.movimientos.map((m) =>
        m.persona === 'Lucía Vera' && m.estado === 'Pendiente'
          ? { ...m, estado: 'Cobrado' as const, cuenta: 'Banco' as const, fecha: HOY }
          : m,
      ),
    }
    const despues = entra(pagada, '2026-12-01')
    expect(de(despues, 'Lucía Vera', 'Agua')).toEqual(de(pagada, 'Lucía Vera', 'Agua'))
    expect(de(despues, 'Inés Paz', 'Agua')).toHaveLength(1)
  })
})
