import { describe, expect, it } from 'vitest'
import { leerPlata, leerPlataExacta, pesos, plata, separarMiles } from '../src/dominio/plata.ts'

describe('plata', () => {
  it('se escribe y se lee igual', () => {
    expect(plata(123456789)).toBe('$1.234.567,89')
    expect(plata(-5000)).toBe('−$50')
    expect(leerPlata('1.000.000,50')).toBe(pesos(1_000_001))
    expect(leerPlataExacta('12.345,67')).toBe(1234567)
    expect(leerPlata('abc')).toBeNull()
    expect(leerPlata('1.00')).toBe(100)
    expect(separarMiles('456700', '45670')).toBe('456.700')
  })
})
