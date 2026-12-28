import { describe, expect, it } from 'vitest'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { aceptar } from '../src/dominio/boletas.ts'
import {
  alquileresDe,
  alta,
  baja,
  confirmarAumento,
  corregirContrato,
  crearAlquileres,
  renovar,
  verContratos,
} from '../src/dominio/contratos.ts'
import { pesos } from '../src/dominio/plata.ts'
import { HOY, hacer } from './ayuda.ts'

describe('contratos', () => {
  const nuevo = {
    unidad: 'Depto 2',
    inquilino: ' Ana  Paz ',
    telefono: '3496 400123',
    entrada: '2027-01-15',
    monto: pesos(285_000),
    indice: 'ICL' as const,
    personas: 2,
    medioMes: true,
  }

  it('entra alguien: contrato, ocupación y primer alquiler', () => {
    let d = ejemplo(HOY)
    const plan = alta(d, nuevo)
    d = hacer(d, plan)
    const c = d.contratos.at(-1)
    expect(c).toMatchObject({ inquilino: 'Ana Paz', telefono: '+54 9 3496 400123' })
    const m = d.movimientos.at(-1)
    expect(m).toMatchObject({
      concepto: 'Alquiler enero (medio mes)',
      monto: pesos(142_500),
      fecha: '2027-01-15',
    })
    expect(d.ocupacion.at(-1)).toMatchObject({ personas: 2, desde: '2027-01-15' })
    // No se crea dos veces.
    expect(alquileresDe(d, '2027-01').find((a) => a.contrato.id === c?.id)?.ya).toBe(true)
    expect(() => alta(d, { ...nuevo, inquilino: 'Otro' })).toThrow('ya tiene a Ana Paz')
  })

  it('se va: queda vacía y se anulan los alquileres que siguen', () => {
    let d = ejemplo(HOY)
    d = hacer(d, crearAlquileres(d, '2027-02'))
    const plan = baja(d, 'c-uno', '2027-01-20', HOY)
    expect(plan.detalle).toContain('Se anula Alquiler febrero ($285.000)')
    d = hacer(d, plan)
    expect(
      d.movimientos.filter((m) => m.persona === 'Pablo Sosa' && m.estado === 'Anulado'),
    ).toHaveLength(1)
    expect(d.ocupacion.at(-1)).toMatchObject({
      unidad: 'Depto 1',
      personas: 0,
      desde: '2027-01-21',
    })
  })

  it('un aumento no cambia los meses de antes', () => {
    let d = ejemplo('2027-02-25')
    d = hacer(d, confirmarAumento(d, 'c-uno', pesos(320_000), '2027-02-25'))
    const de = (mes: string) =>
      d.movimientos.find(
        (m) => m.persona === 'Pablo Sosa' && m.periodo === mes && m.categoria === 'Alquiler',
      )
    expect(de('2027-03')?.monto).toBe(pesos(320_000))
    expect(verContratos(d, '2027-02-25').find((c) => c.id === 'c-uno')).toMatchObject({
      monto: pesos(285_000),
      proximo: '2027-07-01',
    })
    expect(() => confirmarAumento(d, 'c-uno', pesos(400_000), '2027-02-25')).toThrow('días antes')
  })

  it('renovar cambia el fin y, desde cuando se diga, el monto', () => {
    let d = ejemplo(HOY)
    d = hacer(
      d,
      renovar(d, 'c-pan', { salida: '2029-03-01', monto: pesos(400_000), desde: '2027-03-01' }),
    )
    d = hacer(d, crearAlquileres(d, '2027-02'))
    d = hacer(d, crearAlquileres(d, '2027-03'))
    const montos = d.movimientos
      .filter((m) => m.concepto.includes('Panadería'))
      .map((m) => m.monto / 100)
    expect(montos).toEqual([320_000, 320_000, 400_000])
  })

  it('cambiar el nombre lo cambia en todos lados, y las fechas recalculan las boletas', () => {
    let d = ejemplo(HOY)
    d = hacer(d, aceptar(d, ['b-agua2']))
    const c = d.contratos.find((x) => x.id === 'c-uno')
    if (!c) throw new Error()
    const campos = {
      telefono: c.telefono,
      entrada: c.entrada,
      salida: '2026-12-01',
      indice: c.indice,
    }
    d = hacer(d, corregirContrato(d, 'c-uno', { ...campos, inquilino: 'Pablo S.' }))
    expect(d.movimientos.some((m) => m.persona === 'Pablo Sosa')).toBe(false)
    const agua = d.movimientos.find(
      (m) => m.vinculo?.de === 'boleta' && m.vinculo.id === 'b-agua2' && m.tipo === 'Ingreso',
    )
    // 31 de 61 días × 20 % de 148.200, hacia arriba.
    expect(agua?.monto).toBe(pesos(16_000))
  })
})
