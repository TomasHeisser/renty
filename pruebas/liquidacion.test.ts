import { describe, expect, it } from 'vitest'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { aceptar, type BoletaCompleta, previa } from '../src/dominio/boletas.ts'
import { baja } from '../src/dominio/contratos.ts'
import { deudores } from '../src/dominio/inicio.ts'
import { estimarSalida, liquidar } from '../src/dominio/liquidacion.ts'
import { pesos } from '../src/dominio/plata.ts'
import type { Boleta } from '../src/dominio/tipos.ts'
import { HOY, hacer } from './ayuda.ts'

describe('salida con estimado', () => {
  it('estima lo que falta llegar y después no se cobra dos veces', () => {
    let d = ejemplo(HOY)
    d = hacer(d, aceptar(d, ['b-agua1', 'b-agua2']))
    d = hacer(d, baja(d, 'c-uno', '2027-01-31', HOY))
    const estimado = estimarSalida(d, 'c-uno', '2027-01-31')
    // Luz: 32.000 × 2 cuotas en 60 días, 97 días sin facturar, más la cuota 2 que no llegó.
    expect(estimado.map((e) => [e.servicio, e.dias, e.monto / 100])).toEqual([
      ['Luz', 97, 136_000],
      ['Agua', 31, 31_000],
    ])
    d = hacer(d, liquidar(d, 'c-uno', estimado))
    const debe = deudores(d, '2027-01', HOY).find((x) => x.persona === 'Pablo Sosa')
    expect(debe?.movimientos.some((m) => m.concepto.startsWith('Luz estimado'))).toBe(true)
    const luz: Boleta = {
      ...(d.boletas.find((b) => b.id === 'b-luz1') as Boleta),
      id: 'luz2',
      estado: 'porRevisar',
      desde: '2026-10-26',
      hasta: '2026-12-26',
      vto1: '2027-02-09',
      vto2: '',
      monto2: 0,
      monto1: pesos(50_000),
    }
    delete luz.reparto
    d.boletas.push(luz)
    const p = previa(luz as BoletaCompleta, d)
    expect(p.avisos.join()).toContain('ya pagó un estimado')
    expect(p.reparto.casa).toBe(pesos(50_000))
    d = hacer(d, aceptar(d, ['luz2']))
    expect(
      d.movimientos.filter((m) => m.vinculo?.de === 'boleta' && m.vinculo.id === 'luz2'),
    ).toHaveLength(1)
    // Corregir una boleta anterior sigue cobrándosela.
    const agua = d.movimientos.filter(
      (m) => m.vinculo?.de === 'boleta' && m.vinculo.id === 'b-agua2',
    )
    expect(agua).toHaveLength(2)
  })
})
