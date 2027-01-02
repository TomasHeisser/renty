import { describe, expect, it } from 'vitest'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { aceptar } from '../src/dominio/boletas.ts'
import { cobrar, corregir } from '../src/dominio/cobros.ts'
import { corregirContrato, corregirMonto } from '../src/dominio/contratos.ts'
import { pesos } from '../src/dominio/plata.ts'
import { type Datos, hecho, raizDe, sumar } from '../src/dominio/tipos.ts'
import { HOY, hacer, mov } from './ayuda.ts'

const cobro = (d: Datos, id: string, banco: number, fecha = HOY) =>
  hacer(
    d,
    cobrar(
      d,
      {
        persona: mov(d, id).persona,
        ids: null,
        banco: pesos(banco),
        efectivo: 0,
        fecha,
        descuentos: [],
      },
      HOY,
    ),
  )
/** Deja una sola deuda de esa persona y cobra una parte. */
const enPartes = (d: Datos, id: string, banco: number) => {
  const { persona } = mov(d, id)
  const movimientos = d.movimientos.filter((m) => m.persona !== persona || m.id === id)
  return cobro({ ...d, movimientos }, id, banco)
}
const partes = (d: Datos, id: string) => d.movimientos.filter((m) => raizDe(m) === id)
const saldoDe = (d: Datos, id: string) => partes(d, id).find((m) => m.estado === 'Pendiente')
const debe = (d: Datos, id: string) => sumar(partes(d, id), (m) => m.monto)

describe('corregir algo que se cobró en partes', () => {
  const conSaldo = () => {
    const d = ejemplo(HOY)
    const pendiente = d.movimientos.find(
      (m) => m.categoria === 'Alquiler' && m.estado === 'Pendiente' && !m.parteDe,
    )
    if (!pendiente) throw new Error('Falta un alquiler pendiente')
    return { d: enPartes(d, pendiente.id, 200_000), id: pendiente.id, total: pendiente.monto }
  }

  it('si entró menos, lo que falta pasa al saldo', () => {
    const { d, id, total } = conSaldo()
    const plan = corregir(d, id, { monto: pesos(150_000) })
    expect(plan.mensaje).toContain('el saldo queda en $')
    const c = hacer(d, plan)
    expect(debe(c, id)).toBe(total)
    expect(saldoDe(c, id)?.monto).toBe(total - pesos(150_000))
  })

  it('si entró todo, no queda saldo y vuelve a ser uno solo', () => {
    const { d, id, total } = conSaldo()
    const c = hacer(d, corregir(d, id, { monto: total }))
    expect(partes(c, id)).toHaveLength(1)
    expect(mov(c, id)).toMatchObject({ monto: total, parteDe: '', estado: 'Cobrado' })
  })

  it('si entró más que el total, lo dice', () => {
    const { d, id, total } = conSaldo()
    const plan = corregir(d, id, { monto: total + pesos(5_000) })
    expect(plan.mensaje).toContain('$5.000 más que el total')
    expect(saldoDe(hacer(d, plan), id)).toBeUndefined()
  })

  it('un saldo escrito a mano no lo cambia un arreglo del contrato ni de la boleta', () => {
    const { d, id } = conSaldo()
    const saldo = saldoDe(d, id)
    if (!saldo) throw new Error('Falta el saldo')
    let c = hacer(d, corregir(d, saldo.id, { monto: pesos(5_000) }))
    const { vinculo } = mov(c, id)
    const cuota = c.alquileres.filter((a) => a.contrato === vinculo?.id).at(-1)
    if (!cuota) throw new Error('Falta el monto del contrato')
    c = hacer(c, corregirMonto(c, cuota.contrato, { ...cuota, monto: pesos(300_000) }))
    expect(mov(c, saldo.id).monto).toBe(pesos(5_000))
  })

  it('tampoco el de un servicio', () => {
    let d = ejemplo(HOY)
    d = hacer(d, aceptar(d, ['b-agua1']))
    const m = d.movimientos.find((x) => x.vinculo?.id === 'b-agua1' && x.tipo === 'Ingreso')
    if (!m) throw new Error('Falta el reintegro')
    d = enPartes(d, m.id, 10_000)
    const saldo = saldoDe(d, m.id)
    d = hacer(d, corregir(d, saldo?.id ?? '', { monto: pesos(5_000) }))
    const c = d.contratos.find((x) => x.id === 'c-uno')
    if (!c) throw new Error('Falta el contrato')
    d = hacer(d, corregirContrato(d, c.id, { ...c, entrada: '2026-07-02' }))
    expect(saldoDe(d, m.id)?.monto).toBe(pesos(5_000))
  })

  it('al juntarse, se conservan las notas de cada parte', () => {
    const { d, id, total } = conSaldo()
    const saldo = saldoDe(d, id)
    let c = hacer(d, corregir(d, id, { notas: 'transferencia' }))
    c = hacer(c, corregir(c, saldo?.id ?? '', { notas: 'lo trajo el hermano' }))
    c = cobro(c, id, (total - pesos(200_000)) / 100)
    expect(partes(c, id)).toHaveLength(1)
    expect(hecho(mov(c, id))).toBe(true)
    expect(mov(c, id).notas).toBe('transferencia\nlo trajo el hermano')
  })
})
