import { describe, expect, it } from 'vitest'
import { armarOperacion } from '../src/almacen/almacen.ts'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { alDia } from '../src/comun/useBorrador.ts'
import {
  aceptar,
  type BoletaCompleta,
  corregirBoleta,
  repartirEntreInquilinos,
} from '../src/dominio/boletas.ts'
import { cargar, cobrar, corregir } from '../src/dominio/cobros.ts'
import {
  alta,
  baja,
  corregirContrato,
  corregirMonto,
  crearAlquileres,
  renovar,
} from '../src/dominio/contratos.ts'
import { liquidar } from '../src/dominio/liquidacion.ts'
import { pesos } from '../src/dominio/plata.ts'
import type { Boleta, Contrato, Datos, Movimiento } from '../src/dominio/tipos.ts'
import { HOY, hacer, mov, sinOrden } from './ayuda.ts'

describe('lo que encontró la revisión', () => {
  const deBoleta = (d: Datos, id: string, persona?: string) =>
    d.movimientos.filter(
      (m) =>
        m.vinculo?.de === 'boleta' &&
        m.vinculo.id === id &&
        m.tipo === 'Ingreso' &&
        (!persona || m.persona === persona),
    )
  const pagar1 = (d: Datos, id: string, monto: number) => {
    const m = d.movimientos.find((x) => x.id === id) as Movimiento
    return hacer(
      d,
      cobrar(
        { ...d, movimientos: d.movimientos.filter((x) => x.id === id || x.persona !== m.persona) },
        { persona: m.persona, ids: null, banco: monto, efectivo: 0, fecha: HOY, descuentos: [] },
        HOY,
      ),
    )
  }

  it('corregir una boleta cobrada en parte cambia el saldo', () => {
    let d = hacer(ejemplo(HOY), aceptar(ejemplo(HOY), ['b-agua2']))
    const [m] = deBoleta(d, 'b-agua2')
    if (!m) throw new Error()
    d = pagar1(d, m.id, pesos(10_000))
    const suma = (x: Datos) =>
      x.movimientos.filter((y) => (y.parteDe || y.id) === m.id).reduce((t, y) => t + y.monto, 0)
    expect(suma(d)).toBe(m.monto)
    const b = { ...(d.boletas.find((x) => x.id === 'b-agua2') as Boleta), vto2: '' as const }
    const plan = corregirBoleta(d, 'b-agua2', {
      ...b,
      monto1: b.monto1 + pesos(100_000),
      monto2: 0,
    })
    expect(plan.intactos).toHaveLength(0)
    const mas = hacer(d, plan)
    expect(suma(mas)).toBe(mas.boletas.find((x) => x.id === 'b-agua2')?.reparto?.cobrar['Depto 1'])
    expect(suma(mas)).toBe(m.monto + pesos(20_000))
    // Si ya entró más que lo nuevo, no inventa: avisa.
    const menos = corregirBoleta(d, 'b-agua2', { ...b, monto1: pesos(20_000), monto2: 0 })
    expect(menos.intactos.length).toBeGreaterThan(0)
  })

  it('postergar la salida recupera los alquileres y la ocupación', () => {
    let d = ejemplo(HOY)
    d = hacer(d, crearAlquileres(d, '2027-01'))
    const antes = sinOrden(d)
    d = hacer(d, baja(d, 'c-uno', '2026-12-31', HOY))
    const pedido = { monto: pesos(285_000), desde: '2027-02-28' }
    d = hacer(d, renovar(d, 'c-uno', { ...pedido, salida: '2027-02-28' }))
    const enero = d.movimientos.filter(
      (m) => m.persona === 'Pablo Sosa' && m.periodo === '2027-01' && m.categoria === 'Alquiler',
    )
    expect(enero.map((m) => m.estado)).toEqual(['Pendiente'])
    const vacia = d.ocupacion.filter((o) => o.unidad === 'Depto 1' && o.personas === 0)
    expect(vacia.map((o) => o.desde)).toEqual(['2027-03-01'])
    // Sacar la salida desde Corregir deja todo como antes de que se fuera.
    const c = d.contratos.find((x) => x.id === 'c-uno')
    if (!c) throw new Error()
    d = hacer(d, corregirContrato(d, 'c-uno', { ...c, salida: '' }))
    expect(d.ocupacion.some((o) => o.unidad === 'Depto 1' && o.personas === 0)).toBe(false)
    expect(sinOrden(d)).toEqual(antes)
  })

  it('adelantar una salida anula los alquileres que ya no van, y no toca lo cobrado', () => {
    let d = ejemplo(HOY)
    d = hacer(d, baja(d, 'c-uno', '2027-03-31', HOY))
    for (const mes of ['2027-01', '2027-02', '2027-03']) d = hacer(d, crearAlquileres(d, mes))
    const marzo = d.movimientos.find((m) => m.unidad === 'Depto 1' && m.periodo === '2027-03')
    const pago = { estado: 'Cobrado', cuenta: 'Banco', fecha: HOY } as const
    d = hacer(d, corregir(d, marzo?.id ?? '', pago))
    const c = d.contratos.find((x) => x.id === 'c-uno')
    if (!c) throw new Error()
    const plan = corregirContrato(d, 'c-uno', { ...c, salida: '2027-01-31' })
    expect(plan.detalle).toEqual([
      'Depto 1 queda vacía desde el 01/02/2027',
      'Se anula Alquiler febrero ($285.000)',
      'Alquiler marzo ya está cobrado: si hay que devolverlo, cargalo como gasto',
    ])
    d = hacer(d, plan)
    const suyos = d.movimientos.filter(
      (m) => m.unidad === 'Depto 1' && m.categoria === 'Alquiler' && m.periodo >= '2027-01',
    )
    expect(suyos.map((m) => [m.periodo, m.estado]).sort()).toEqual([
      ['2027-01', 'Pendiente'],
      ['2027-02', 'Anulado'],
      ['2027-03', 'Cobrado'],
    ])
  })

  it('un monto nuevo dice qué alquiler ya estaba cobrado con el anterior', () => {
    let d = ejemplo(HOY)
    d = hacer(d, crearAlquileres(d, '2027-01'))
    const enero = d.movimientos.find(
      (m) => m.unidad === 'Depto 1' && m.periodo === '2027-01' && m.categoria === 'Alquiler',
    )
    const pago = { estado: 'Cobrado', cuenta: 'Banco', fecha: HOY } as const
    d = hacer(d, corregir(d, enero?.id ?? '', pago))
    const plan = corregirMonto(d, 'c-uno', { desde: '2027-01-01', monto: pesos(300_000) })
    expect(plan.mensaje).toContain('no cambió lo que ya se movió: Alquiler enero ($285.000)')
    expect(hacer(d, plan).movimientos.find((m) => m.id === enero?.id)?.monto).toBe(pesos(285_000))
  })

  it('después de una liquidación, si se queda, lo nuevo se le cobra', () => {
    let d = ejemplo(HOY)
    d = hacer(d, baja(d, 'c-uno', '2027-01-31', HOY))
    d = hacer(d, liquidar(d, 'c-uno', [{ servicio: 'Luz', monto: pesos(50_000) }]))
    expect(() => liquidar(d, 'c-uno', [{ servicio: 'Luz', monto: 1 }])).toThrow('ya tiene')
    d = hacer(
      d,
      renovar(d, 'c-uno', { salida: '2027-12-31', monto: pesos(285_000), desde: '2027-12-31' }),
    )
    const luz = (id: string, desde: string, hasta: string, vto1: string): Boleta => {
      const { reparto: _, ...b } = d.boletas.find((x) => x.id === 'b-luz1') as Boleta
      const resto = { vto2: '' as const, monto2: 0, monto1: pesos(60_000) }
      return { ...b, id, estado: 'porRevisar', desde, hasta, vto1, ...resto }
    }
    d.boletas.push(
      luz('abril', '2027-03-31', '2027-05-31', '2027-07-09'),
      luz('partida', '2027-01-01', '2027-03-02', '2027-04-09'),
    )
    d = hacer(d, aceptar(d, ['abril']))
    expect(deBoleta(d, 'abril').map((m) => m.monto)).toEqual([pesos(60_000)])
    // 30 días ya pagados con el estimado y 30 que no.
    d = hacer(d, aceptar(d, ['partida']))
    expect(deBoleta(d, 'partida').map((m) => m.monto)).toEqual([pesos(30_000)])
    expect(d.boletas.find((b) => b.id === 'partida')?.reparto?.casa).toBe(pesos(30_000))
    expect(() => liquidar(d, 'c-uno', [{ servicio: 'Luz', monto: 1 }])).not.toThrow()
  })

  it('uno se va y otro entra el mismo día: la unidad no queda vacía', () => {
    let d = ejemplo(HOY)
    d = hacer(d, baja(d, 'c-uno', '2027-01-15', HOY))
    const plan = alta(d, {
      unidad: 'Depto 1',
      inquilino: 'Ana Paz',
      telefono: '',
      entrada: '2027-01-15',
      monto: pesos(300_000),
      indice: 'ICL',
      personas: 1,
      medioMes: true,
    })
    d = hacer(d, plan)
    const suya = d.ocupacion.filter((o) => o.unidad === 'Depto 1' && o.desde >= '2027-01-01')
    expect(suya.map((o) => [o.desde, o.personas])).toEqual([['2027-01-15', 1]])
    expect(plan.detalle.join()).not.toContain('Ya estaba cargado')
  })

  it('un sobrante de antes del saldo inicial no toca la caja', () => {
    const d = ejemplo(HOY)
    const plan = cobrar(
      d,
      {
        persona: 'Pablo Sosa',
        ids: null,
        banco: pesos(900_000),
        efectivo: 0,
        fecha: '2026-11-10',
        descuentos: [],
        sobranteAAjuste: true,
        permitirCerrado: true,
      },
      HOY,
    )
    expect(plan.cambios.some((c) => c.en === 'ajustes')).toBe(false)
  })

  it('con muchos inquilinos y poca plata, las partes no pasan del total', () => {
    const d = ejemplo(HOY)
    const uno = d.contratos.find((c) => c.id === 'c-uno') as Contrato
    const con = (id: string, entrada: string, salida: string): Contrato => ({
      ...uno,
      ...{ id, inquilino: id, entrada, salida },
    })
    const tres = [
      con('a', '2026-01-01', '2026-11-10'),
      con('b', '2026-11-11', '2026-11-30'),
      con('c', '2026-12-01', ''),
    ]
    const b = d.boletas.find((x) => x.id === 'b-agua2') as BoletaCompleta
    const partes = repartirEntreInquilinos('Depto 1', b, tres, pesos(1000), pesos(1000))
    expect(partes.reduce((t, p) => t + p.monto, 0)).toBe(pesos(1000))
  })

  it('el nombre nuevo llega también a lo suyo en otra unidad', () => {
    let d = ejemplo(HOY)
    const c = d.contratos.find((x) => x.id === 'c-uno') as Contrato
    const [algo] = d.movimientos
    if (!algo) throw new Error()
    d.movimientos.push({
      ...algo,
      ...{ id: 'vuelto', unidad: 'General', persona: 'Pablo Sosa', tipo: 'Gasto' },
    })
    d = hacer(d, corregirContrato(d, 'c-uno', { ...c, inquilino: 'Pablo S.' }))
    expect(mov(d, 'vuelto').persona).toBe('Pablo S.')
  })

  it('lo que la base no aceptaría se avisa antes de guardar', () => {
    const d = ejemplo(HOY)
    const base = { tipo: 'Gasto', categoria: 'Auto', unidad: 'General', cuenta: 'Banco' } as const
    const guardar = (monto: number, concepto: string) => {
      const plan = cargar(d, { ...base, fecha: HOY, monto, concepto })
      return armarOperacion(d, plan.cambios, plan.mensaje)
    }
    expect(() => guardar(100, 'x'.repeat(301))).toThrow('acortalo a 300')
    expect(() => guardar(pesos(200_000_000_000), 'x')).toThrow('demasiado grande')
    expect(guardar(100, 'x'.repeat(300)).pasos).toHaveLength(1)
  })

  it('un borrador viejo no pisa lo que cambió en el medio', () => {
    const base = { estado: 'Pendiente', cuenta: '', notas: '' }
    const pagado = { estado: 'Pagado', cuenta: 'Banco', notas: '' }
    expect(alDia({ base, valores: { ...base, notas: 'hola' } }, pagado).valores).toEqual({
      ...pagado,
      notas: 'hola',
    })
    expect(alDia({ base, valores: { ...base, estado: 'Anulado' } }, pagado).valores).toEqual(pagado)
  })
})
