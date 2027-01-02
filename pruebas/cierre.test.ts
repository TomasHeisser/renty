import { describe, expect, it } from 'vitest'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { avisosDeHoy } from '../src/dominio/avisos.ts'
import {
  borrarAjuste,
  cerrar,
  controlVigente,
  corregirCierre,
  guardarAjuste,
  guardarControl,
  reabrir,
  reajustar,
  ultimoControl,
} from '../src/dominio/cierre.ts'
import { cargar, pagar } from '../src/dominio/cobros.ts'
import { mesDeCaja, mesesDeCaja, total } from '../src/dominio/cuentas.ts'
import { pesos } from '../src/dominio/plata.ts'
import { HOY, hacer, mov } from './ayuda.ts'

describe('cierre', () => {
  const alDia = () => {
    const d = ejemplo(HOY)
    // Noviembre del ejemplo coincide.
    expect(mesDeCaja(d, '2026-11').descuadrado).toBe(false)
    return d
  }

  it('cerrar deja el mes en cero y reabrir lo deja como estaba', () => {
    const d = alDia()
    const real = { banco: pesos(1_400_000), efectivo: pesos(600_000) }
    const plan = cerrar(
      d,
      { mes: '2026-12', real, aunqueNoTermino: true, preparar: false },
      '2026-12-28',
    )
    let c = hacer(d, plan)
    expect(mesDeCaja(c, '2026-12')).toMatchObject({ cerrado: true, descuadrado: false })
    expect(mesDeCaja(c, '2027-01').inicial).toEqual(real)
    // Lo que se paga después va al 1° de enero.
    c = hacer(c, pagar(c, { items: [{ id: 'M0010' }], cuenta: 'Banco', fecha: '2026-12-29' }))
    expect(mov(c, 'M0010')).toMatchObject({ fecha: '2027-01-01', diaReal: '2026-12-29' })
    expect(mesDeCaja(c, '2027-01').esperado.banco).toBe(real.banco - pesos(38_000))
    c = hacer(
      c,
      guardarControl(c, { banco: pesos(1_362_000), efectivo: real.efectivo }, '2026-12-30'),
    )
    expect(ultimoControl(c)?.total).toBe(0)
    c = hacer(
      c,
      corregirCierre(c, '2026-12', { banco: pesos(1_390_000), efectivo: pesos(600_500) }),
    )
    expect(mesDeCaja(c, '2026-12').descuadrado).toBe(false)
    const abre = reabrir(c, '2026-12')
    expect(abre.vuelven).toHaveLength(1)
    c = hacer(c, abre)
    expect(mov(c, 'M0010').fecha).toBe('2026-12-29')
    expect(c.ajustes).toHaveLength(0)
    const sinPago = hacer(
      d,
      pagar(d, { items: [{ id: 'M0010' }], cuenta: 'Banco', fecha: '2026-12-29' }),
    )
    expect(mesDeCaja(c, '2026-12').esperado).toEqual(mesDeCaja(sinPago, '2026-12').esperado)
  })

  it('cerrar crea los alquileres que faltan, menos los que esperan la renovación', () => {
    const d = alDia()
    d.contratos = d.contratos.map((c) => (c.id === 'c-pan' ? { ...c, salida: '2027-01-15' } : c))
    const plan = cerrar(
      d,
      { mes: '2026-12', real: { banco: 0, efectivo: 0 }, aunqueNoTermino: true, preparar: true },
      HOY,
    )
    expect(plan.mensaje).toContain('1 alquiler de enero')
    expect(plan.mensaje).toContain('Panadería espera la renovación')
  })

  it('corregir un mes con el siguiente también cerrado deja los dos en cero', () => {
    let d = alDia()
    d = hacer(
      d,
      cerrar(
        d,
        { mes: '2026-12', real: { banco: pesos(10), efectivo: pesos(5) }, preparar: false },
        '2027-01-02',
      ),
    )
    d = hacer(
      d,
      cerrar(
        d,
        { mes: '2027-01', real: { banco: pesos(30), efectivo: pesos(9) }, preparar: false },
        '2027-02-02',
      ),
    )
    for (const real of [
      { banco: pesos(12), efectivo: pesos(5) },
      { banco: pesos(8), efectivo: pesos(9) },
      { banco: pesos(1), efectivo: pesos(1) },
    ]) {
      d = hacer(d, corregirCierre(d, '2026-12', real))
      expect(mesesDeCaja(d, '2027-01').map((m) => m.descuadrado)).toEqual([false, false, false])
    }
    expect(() => reabrir(d, '2026-12')).toThrow('último')
    d = hacer(d, reabrir(d, '2027-01'))
    expect(mesDeCaja(d, '2027-01').cerrado).toBe(false)
    expect(d.ajustes.filter((a) => a.mes === '2027-01')).toHaveLength(0)
  })

  it('reajustar arregla un mes que dejó de coincidir', () => {
    let d = alDia()
    d = hacer(
      d,
      cerrar(d, { mes: '2026-12', real: { banco: 0, efectivo: 0 }, preparar: false }, '2027-01-02'),
    )
    d.config = { ...d.config, bancoInicial: d.config.bancoInicial + pesos(100) }
    d.cierres = d.cierres.map((c) =>
      c.id === '2026-11' ? { ...c, real: { banco: d.config.bancoInicial, efectivo: 0 } } : c,
    )
    expect(mesDeCaja(d, '2026-12').descuadrado).toBe(true)
    expect(avisosDeHoy(d, '2027-01-02')[0]?.id).toBe('reajustar-2026-12')
    d = hacer(d, reajustar(d, '2026-12'))
    expect(mesDeCaja(d, '2026-12').descuadrado).toBe(false)
  })

  it('pasar plata de una cuenta a la otra no es una diferencia', () => {
    let d = alDia()
    const { esperado } = mesDeCaja(d, '2026-12')
    const real = { banco: 0, efectivo: total(esperado) }
    d = hacer(d, guardarControl(d, real, HOY))
    expect(ultimoControl(d)).toMatchObject({ total: 0, pasaje: null })
    expect(mesDeCaja(d, '2026-12').esperado).toEqual(real)
    expect(() => borrarAjuste(d, 'nada')).toThrow()
  })

  it('se controla y se cierra por el total, sin importar en qué cuenta está', () => {
    let d = ejemplo(HOY)
    const { esperado } = mesDeCaja(d, '2026-12')
    // Sacó todo del banco, y además faltan $1.000.
    const real = { banco: 0, efectivo: total(esperado) - pesos(1000) }
    const control = guardarControl(d, real, HOY)
    expect(control.mensaje).toBe('Control guardado: faltan $1.000')
    const plan = cerrar(d, { mes: '2026-12', real, aunqueNoTermino: true, preparar: false }, HOY)
    expect(plan.mensaje).toBe('Diciembre 2026 cerrado · ajuste de −$1.000')
    expect(plan.cambios.filter((c) => c.en === 'ajustes')).toHaveLength(1)
    d = hacer(d, plan)
    expect(mesDeCaja(d, '2026-12').descuadrado).toBe(false)
    expect(mesDeCaja(d, '2027-01').inicial).toEqual(real)
    // Contar mal una cuenta y corregirla sin cambiar el total no genera ningún ajuste.
    const otra = corregirCierre(d, '2026-12', { banco: real.efectivo, efectivo: 0 })
    expect(otra.cambios).toHaveLength(1)
    expect(mesDeCaja(hacer(d, otra), '2026-12').descuadrado).toBe(false)
  })

  it('los ajustes de un mes cerrado no se tocan', () => {
    let d = alDia()
    const campos = {
      fecha: '2026-12-05',
      monto: -pesos(500),
      cuenta: 'Banco' as const,
      nota: 'compra',
    }
    d = hacer(d, guardarAjuste(d, null, campos))
    const id = d.ajustes[0]?.id ?? ''
    d = hacer(d, guardarAjuste(d, id, { ...campos, monto: -pesos(600) }))
    expect(d.ajustes[0]?.monto).toBe(-pesos(600))
    expect(() => guardarAjuste(d, null, { ...campos, fecha: '2026-11-25' })).toThrow('cerrado')
  })
})

describe('cerrar un mes que ya terminó', () => {
  const hoy = '2027-01-05'
  const conEnero = () => {
    let d = ejemplo(HOY)
    d = hacer(
      d,
      cargar(d, {
        tipo: 'Ingreso',
        monto: pesos(500_000),
        concepto: 'Reintegro',
        categoria: 'Otros ingresos',
        unidad: 'General',
        cuenta: 'Banco',
        fecha: '2027-01-03',
      }),
    )
    return d
  }

  it('lo que se movió en enero no queda en diciembre ni se cuenta dos veces', () => {
    const d = conEnero()
    const hay = mesDeCaja(d, '2027-01').esperado
    const plan = cerrar(d, { mes: '2026-12', real: hay, preparar: false }, hoy)
    expect(plan.mensaje).toBe('Diciembre 2026 cerrado · coincide justo')
    const c = hacer(d, plan)
    expect(c.ajustes).toEqual(d.ajustes)
    expect(mesDeCaja(c, '2026-12').real).toEqual(mesDeCaja(d, '2026-12').esperado)
    expect(mesDeCaja(c, '2027-01').esperado).toEqual(hay)
  })

  it('una diferencia de verdad sigue yendo al ajuste, y el saldo queda en lo que hay', () => {
    const d = conEnero()
    const e = mesDeCaja(d, '2027-01').esperado
    const hay = { banco: e.banco - pesos(10_000), efectivo: e.efectivo }
    const c = hacer(d, cerrar(d, { mes: '2026-12', real: hay, preparar: false }, hoy))
    expect(c.ajustes.filter((a) => a.origen === 'cierre').map((a) => a.monto)).toEqual([
      pesos(-10_000),
    ])
    expect(mesDeCaja(c, '2026-12').descuadrado).toBe(false)
    expect(mesDeCaja(c, '2027-01').esperado).toEqual(hay)
  })

  it('si en enero se pasó plata de una cuenta a la otra, ninguna queda en negativo', () => {
    const d = conEnero()
    const todo = total(mesDeCaja(d, '2027-01').esperado)
    const hay = { banco: 0, efectivo: todo }
    const c = hacer(d, cerrar(d, { mes: '2026-12', real: hay, preparar: false }, hoy))
    const real = mesDeCaja(c, '2026-12').real
    expect(real?.banco).toBeGreaterThanOrEqual(0)
    expect(real?.efectivo).toBeGreaterThanOrEqual(0)
    expect(mesDeCaja(c, '2027-01').esperado).toEqual(hay)
    expect(mesDeCaja(c, '2026-12').descuadrado).toBe(false)
  })

  it('no se puede cerrar con menos de lo que entró después', () => {
    const d = conEnero()
    const hay = { banco: pesos(1_000), efectivo: 0 }
    expect(() => cerrar(d, { mes: '2026-12', real: hay, preparar: false }, hoy)).toThrow('Fijate')
  })

  it('un control se ofrece solo si después no se movió nada', () => {
    let d = conEnero()
    d = hacer(d, guardarControl(d, mesDeCaja(d, '2027-01').esperado, hoy))
    expect(controlVigente(d, hoy)?.fecha).toBe(hoy)
    d = hacer(d, pagar(d, { items: [{ id: 'M0010' }], cuenta: 'Banco', fecha: hoy }))
    expect(controlVigente(d, hoy)).toBeNull()
  })
})
