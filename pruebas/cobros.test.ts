import { describe, expect, it } from 'vitest'
import { ejemplo, vacio } from '../src/almacen/ejemplo.ts'
import { cargar, cobrar, corregir } from '../src/dominio/cobros.ts'
import { corregirMonto } from '../src/dominio/contratos.ts'
import { avisoDeInicio, mesDeCaja, total } from '../src/dominio/cuentas.ts'
import { pesos } from '../src/dominio/plata.ts'
import type { Datos, Movimiento } from '../src/dominio/tipos.ts'
import { HOY, hacer, mov } from './ayuda.ts'

describe('cobros', () => {
  it('un cobro parcial deja el saldo y después se junta', () => {
    let d = ejemplo(HOY)
    const parcial = cobrar(
      d,
      {
        persona: 'Pablo Sosa',
        ids: null,
        banco: pesos(100_000),
        efectivo: 0,
        fecha: HOY,
        descuentos: [],
      },
      HOY,
    )
    // Lo más viejo primero: 24.500 de noviembre y 75.500 del saldo del alquiler.
    expect(parcial.deuda).toEqual({
      ahora: pesos(9_500 + 32_000),
      despues: pesos(285_000),
      meses: ['2027-01'],
    })
    expect(parcial.mensaje).toContain('queda debiendo $41.500 (y $285.000 de enero)')
    d = hacer(d, parcial)
    const saldo = d.movimientos.find((m) => m.monto === pesos(9_500))
    expect(saldo?.estado).toBe('Pendiente')
    d = hacer(
      d,
      cobrar(
        d,
        {
          persona: 'Pablo Sosa',
          ids: [saldo?.id ?? ''],
          banco: 0,
          efectivo: pesos(9_500),
          fecha: HOY,
          descuentos: [],
        },
        HOY,
      ),
    )
    const alquiler = mov(d, 'M0003')
    expect(alquiler).toMatchObject({
      monto: pesos(285_000),
      cuenta: 'Mixto',
      efectivoMixto: pesos(9_500),
      parteDe: '',
      concepto: 'Alquiler diciembre',
    })
    expect(d.movimientos.filter((m) => m.parteDe === 'M0003')).toHaveLength(0)
  })

  describe('si se deben lo mismo, se compensa sin que entre plata', () => {
    /** Pablo debe $141.500 y enero ($285.000). Tomás le debe un arreglo que pagó Pablo. */
    const conArreglo = (monto: number) => {
      const d = ejemplo(HOY)
      const base = d.movimientos.find((m) => m.tipo === 'Gasto' && m.estado === 'Pendiente')
      const arreglo = { ...base, id: 'arreglo', monto: pesos(monto), persona: 'Pablo Sosa' }
      Object.assign(arreglo, { concepto: 'Persiana', periodo: '2026-12', parteDe: '' })
      return { ...d, movimientos: [...d.movimientos, arreglo as Movimiento] }
    }
    const compensar = (d: Datos) =>
      cobrar(
        d,
        {
          persona: 'Pablo Sosa',
          ids: null,
          banco: 0,
          efectivo: 0,
          fecha: HOY,
          descuentos: ['arreglo'],
        },
        HOY,
      )
    const cobrado = (antes: Datos, d: Datos) => {
      const suyos = (x: Datos) =>
        x.movimientos
          .filter((m) => m.persona === 'Pablo Sosa' && m.estado === 'Cobrado')
          .reduce((s, m) => s + m.monto, 0)
      return suyos(d) - suyos(antes)
    }

    it('quedan los dos movimientos enteros, y entre los dos dan cero', () => {
      const antes = conArreglo(141_500)
      const plan = compensar(antes)
      expect(plan.mensaje).toBe('Compensaste $141.500 con Pablo Sosa')
      const d = hacer(antes, plan)
      expect(mov(d, 'arreglo')).toMatchObject({ estado: 'Pagado', monto: pesos(141_500) })
      expect(cobrado(antes, d)).toBe(pesos(141_500))
      expect(mesDeCaja(d, '2026-12').esperado).toEqual(mesDeCaja(antes, '2026-12').esperado)
      expect(plan.cambios.some((c) => c.en === 'ajustes')).toBe(false)
    })

    it('si él debe más, queda debiendo el resto', () => {
      const antes = conArreglo(100_000)
      const plan = compensar(antes)
      expect(plan.deuda.ahora).toBe(pesos(41_500))
      const d = hacer(antes, plan)
      expect(cobrado(antes, d)).toBe(pesos(100_000))
      expect(total(mesDeCaja(d, '2026-12').esperado)).toBe(
        total(mesDeCaja(antes, '2026-12').esperado),
      )
    })

    it('si Tomás debe más, le sigue debiendo el resto', () => {
      const antes = conArreglo(435_000)
      const plan = compensar(antes)
      expect(plan.mensaje).toContain('le seguís debiendo $8.500')
      const d = hacer(antes, plan)
      expect(mov(d, 'arreglo')).toMatchObject({ estado: 'Pagado', monto: pesos(426_500) })
      const saldo = d.movimientos.find((m) => m.concepto === 'Persiana (saldo)')
      expect(saldo).toMatchObject({ estado: 'Pendiente', monto: pesos(8_500) })
      expect(total(mesDeCaja(d, '2026-12').esperado)).toBe(
        total(mesDeCaja(antes, '2026-12').esperado),
      )
    })

    it('sin plata ni descuento, sigue pidiendo cuánto entró', () => {
      const pedido = { persona: 'Pablo Sosa', ids: null, banco: 0, efectivo: 0, fecha: HOY }
      expect(() => cobrar(ejemplo(HOY), { ...pedido, descuentos: [] }, HOY)).toThrow(
        'Falta cuánto entró',
      )
    })
  })

  it('una fecha de antes del saldo inicial avisa que no cambia el saldo', () => {
    const d = vacio('2026-11-23')
    expect(avisoDeInicio('2026-11-22', d)).toBe('Es de antes del 23/11: no cambia el saldo')
    expect(avisoDeInicio('2026-11-23', d)).toBe('')
  })

  it('lo pagado por las dos cuentas se puede corregir', () => {
    let d = ejemplo(HOY)
    d = hacer(
      d,
      cobrar(
        d,
        {
          persona: 'Inmobiliaria',
          ids: ['M0005'],
          banco: pesos(500_000),
          efectivo: pesos(10_000),
          fecha: HOY,
          descuentos: [],
        },
        HOY,
      ),
    )
    expect(mov(d, 'M0005').cuenta).toBe('Mixto')
    expect(() => corregir(d, 'M0005', { monto: pesos(400_000) })).toThrow('elegí una')
    d = hacer(d, corregir(d, 'M0005', { cuenta: 'Banco' }))
    expect(mov(d, 'M0005').efectivoMixto).toBeUndefined()
    d = hacer(d, corregir(d, 'M0005', { estado: 'Pendiente' }))
    expect(mov(d, 'M0005')).toMatchObject({ estado: 'Pendiente', cuenta: '', fecha: '2026-12-10' })
  })

  it('volver a pendiente recupera el monto del contrato, salvo que se haya escrito a mano', () => {
    let d = ejemplo(HOY)
    d = hacer(d, corregir(d, 'M0002', { estado: 'Pendiente' }))
    expect(mov(d, 'M0002').monto).toBe(pesos(520_000))
    d = hacer(d, corregir(d, 'M0002', { monto: pesos(500_000) }))
    expect(mov(d, 'M0002').montoAMano).toBe(true)
    // Un aumento posterior no pisa lo escrito a mano.
    const monto = d.alquileres.find((a) => a.id === 'q1')
    d = hacer(
      d,
      corregirMonto(d, 'c-kiosco', { id: 'q1', desde: monto?.desde ?? '', monto: pesos(530_000) }),
    )
    expect(mov(d, 'M0002').monto).toBe(pesos(500_000))
    expect(
      d.movimientos.find((m) => m.concepto === 'Alquiler enero' && m.unidad === 'Kiosco')?.monto,
    ).toBe(pesos(530_000))
  })

  it('registrar en un mes cerrado no cambia su cierre', () => {
    let d = ejemplo(HOY)
    const antes = mesDeCaja(d, '2026-11')
    expect(() =>
      cargar(d, {
        tipo: 'Gasto',
        monto: pesos(700),
        concepto: 'Viejo',
        categoria: 'Auto',
        unidad: 'General',
        cuenta: 'Banco',
        fecha: '2026-11-25',
      }),
    ).toThrow('cerrado')
    d = hacer(
      d,
      cargar(d, {
        tipo: 'Gasto',
        monto: pesos(700),
        concepto: 'Viejo',
        categoria: 'Auto',
        unidad: 'General',
        cuenta: 'Banco',
        fecha: '2026-11-25',
        permitirCerrado: true,
      }),
    )
    const despues = mesDeCaja(d, '2026-11')
    expect(despues.esperado).toEqual(antes.esperado)
    expect(despues.descuadrado).toBe(antes.descuadrado)
  })
})
