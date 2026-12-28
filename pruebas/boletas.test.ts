import { describe, expect, it } from 'vitest'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import {
  aceptar,
  type BoletaCompleta,
  corregirBoleta,
  descartar,
  previa,
} from '../src/dominio/boletas.ts'
import { pagar } from '../src/dominio/cobros.ts'
import { pesos } from '../src/dominio/plata.ts'
import type { Boleta, Ocupacion } from '../src/dominio/tipos.ts'
import { HOY, hacer, mov } from './ayuda.ts'

describe('boletas', () => {
  it('aceptar crea el gasto y lo que paga cada uno', () => {
    let d = ejemplo(HOY)
    const ids = ['b-agua1', 'b-agua2']
    const p = previa(d.boletas.find((b) => b.id === 'b-agua1') as BoletaCompleta, d)
    expect(p.reparto).toMatchObject({
      gasto: pesos(153_000),
      cobrar: { 'Depto 1': pesos(30_000) },
      casa: pesos(123_000),
    })
    d = hacer(d, aceptar(d, ids))
    const nuevos = d.movimientos.filter(
      (m) => m.vinculo?.de === 'boleta' && ids.includes(m.vinculo.id),
    )
    expect(
      nuevos.map((m) => `${m.fecha} ${m.tipo} ${m.persona} ${m.concepto} ${m.monto / 100}`).sort(),
    ).toEqual([
      '2026-12-10 Ingreso Pablo Sosa Agua diciembre (cons. 01/11–31/12, cuota 1) 30000',
      '2026-12-14 Gasto ASSA Agua (cuota 1) 153000',
      '2027-01-10 Ingreso Pablo Sosa Agua enero (cons. 01/11–31/12, cuota 2) 30000',
      '2027-01-14 Gasto ASSA Agua (cuota 2) 153000',
    ])
    expect(() => aceptar(d, ids)).toThrow('ya no está')
    // Y no se puede cargar dos veces la misma.
    const doble = {
      ...(d.boletas.find((b) => b.id === 'b-agua1') as Boleta),
      id: 'x',
      estado: 'porRevisar' as const,
    }
    expect(() => aceptar({ ...d, boletas: [...d.boletas, doble] }, ['x'])).toThrow(
      'Ya está cargada',
    )
  })

  it('corregir una ya cargada cambia lo pendiente y avisa de lo que ya se pagó', () => {
    let d = ejemplo(HOY)
    const b = d.boletas.find((x) => x.id === 'b-luz1') as Boleta
    const { desde, hasta, consumo, vto1, vto2, fijo } = b
    const campos = {
      desde,
      hasta,
      consumo,
      vto1,
      vto2,
      fijo,
      monto1: pesos(40_500),
      monto2: pesos(41_000),
    }
    let r = corregirBoleta(d, 'b-luz1', campos)
    expect(r.intactos).toHaveLength(0)
    const c = hacer(d, r)
    expect(mov(c, 'M0007').monto).toBe(pesos(41_000))
    expect(mov(c, 'M0008').monto).toBe(pesos(41_000))
    d = hacer(d, pagar(d, { items: [{ id: 'M0008' }], cuenta: 'Banco', fecha: HOY }))
    r = corregirBoleta(d, 'b-luz1', campos)
    expect(r.mensaje).toContain('no cambió lo que ya se movió: Luz depto 1 (cuota 1) ($32.000)')
    d = hacer(d, r)
    expect(mov(d, 'M0008').monto).toBe(pesos(32_000))
    expect(mov(d, 'M0007').monto).toBe(pesos(41_000))
  })

  it('descartar no crea nada', () => {
    const d = hacer(ejemplo(HOY), descartar(ejemplo(HOY), ['b-agua1', 'b-agua2']))
    expect(d.boletas.filter((b) => b.estado === 'descartada')).toHaveLength(2)
  })

  it('el gas pide confirmar si hubo menos días con gente que con contrato', () => {
    const d = ejemplo(HOY)
    d.ocupacion = d.ocupacion.map(
      (o): Ocupacion => (o.unidad === 'Depto 1' ? { ...o, personas: 0 } : o),
    )
    d.boletas.push({
      ...(d.boletas[2] as Boleta),
      id: 'gas',
      servicio: 'Gas',
      proveedor: 'Esperanza Servicios',
      cuota: '1 de 2',
      desde: '2026-10-31',
      hasta: '2026-12-31',
      vto1: '2027-02-10',
      vto2: '',
      monto1: pesos(80_000),
      monto2: 0,
      fijo: pesos(36_000),
      grupo: 'gas',
    })
    expect(() => aceptar(d, ['gas'])).toThrow('contrato 61 días')
    const ok = hacer(d, aceptar(d, ['gas'], { aunqueNoCoincida: true }))
    expect(
      ok.movimientos.filter((m) => m.vinculo?.de === 'boleta' && m.vinculo.id === 'gas'),
    ).toHaveLength(1)
  })
})
