import { describe, expect, it } from 'vitest'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { avisosDeHoy, boletasQueFaltan } from '../src/dominio/avisos.ts'
import { estadoDeCuenta, recibo } from '../src/dominio/estadoCuenta.ts'
import { deudores, elMes, enQueSeFue, porPagar } from '../src/dominio/inicio.ts'
import { pesos } from '../src/dominio/plata.ts'
import { resumenDelAnio, resumenDelMes } from '../src/dominio/resumen.ts'
import { sugerirCategoria, sugerirUnidad } from '../src/dominio/sugerencias.ts'
import { HOY, mov } from './ayuda.ts'

describe('lo que se muestra', () => {
  it('inicio', () => {
    const d = ejemplo(HOY)
    expect(deudores(d, '2026-12', HOY).map((x) => [x.persona, x.total / 100])).toEqual([
      ['Inmobiliaria', 830_000],
      ['Pablo Sosa', 141_500],
    ])
    expect(porPagar(d, '2026-12').map((m) => m.concepto)).toEqual([
      'Luz depto 1 (cuota 1)',
      'Tasa urbana',
      'Vuelto del mes pasado',
    ])
    expect(elMes(d, '2026-12')).toEqual({
      entro: pesos(720_000),
      salio: pesos(530_000),
      neto: pesos(190_000),
    })
    expect(enQueSeFue(d, '2026-12').some((c) => c.nombre === 'Alquiler propio')).toBe(false)
  })

  it('el estado de cuenta y el recibo', () => {
    const d = ejemplo(HOY)
    expect(estadoDeCuenta(d, 'Pablo Sosa', '2026-12', HOY).texto).toBe(
      [
        'Pendiente al 20/12/2026:',
        '',
        '- Gas noviembre (liq. 2): $24.500',
        '- Alquiler diciembre (saldo): $85.000',
        '- Luz diciembre (cons. 27/08–26/10, cuota 1): $32.000',
        '',
        'TOTAL: $141.500',
      ].join('\n'),
    )
    expect(recibo([mov(d, 'M0002')], pesos(520_000), '2026-12-05', 0)).toBe(
      'Recibí $520.000 el 05/12 por Alquiler diciembre.',
    )
    const arreglo = { monto: pesos(520_000), conceptos: ['Persiana'] }
    expect(recibo([mov(d, 'M0002')], 0, '2026-12-05', 0, arreglo)).toBe(
      'Compensamos $520.000 el 05/12 por Alquiler diciembre.\n\nDescontado: $520.000 de Persiana.',
    )
  })

  it('los resúmenes: Alquiler propio suma siempre y se ve solo en el del año', () => {
    const d = ejemplo(HOY)
    const mes = resumenDelMes(d, '2026-12')
    expect(mes.salio).toBe(pesos(530_000))
    expect(mes.gastos.some((g) => g.nombre === 'Alquiler propio')).toBe(false)
    const anio = resumenDelAnio(d, '2026')
    expect(anio.gastos.find((g) => g.nombre === 'Alquiler propio')?.monto).toBe(pesos(1_200_000))
    expect(anio.gastos.reduce((s, g) => s + g.monto, 0)).toBe(anio.salio)
    expect(anio.ingresos.reduce((s, g) => s + g.monto, 0)).toBe(anio.entro)
  })

  it('los avisos', () => {
    const d = ejemplo(HOY)
    const ids = (dia: string, datos = d) => avisosDeHoy(datos, dia).map((a) => a.id)
    expect(ids(HOY)).toEqual(['por-revisar'])
    expect(boletasQueFaltan(d, '2027-01-02').map((b) => b.id)).toEqual(['b-luz1', 'b-luzc'])
    expect(ids('2027-01-09')).not.toContain('tasa')
    expect(ids('2027-01-10')).toContain('tasa')
    expect(ids('2027-02-19')).toContain('aumento-c-uno')
    expect(ids('2027-03-10')).toContain('seguro-s1')
  })

  it('sugiere la categoría por lo cargado antes o por las palabras', () => {
    const d = ejemplo(HOY)
    expect(sugerirCategoria(d, 'plomero')).toBe('Mantenimiento')
    expect(sugerirCategoria(d, 'cubiertas de la moto')).toBe('Auto')
    expect(sugerirCategoria(d, 'xy')).toBeNull()
    expect(sugerirUnidad(d, 'Auto')).toBe('General')
    expect(sugerirUnidad(d, 'Gas')).toBe('Casa')
  })
})
