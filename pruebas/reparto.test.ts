import { describe, expect, it } from 'vitest'
import { REGLAS } from '../src/almacen/ejemplo.ts'
import { pesos } from '../src/dominio/plata.ts'
import { repartirGas } from '../src/dominio/reparto.ts'

describe('gas', () => {
  // Montos inventados, con las mismas situaciones con las que se definió la regla.
  // Calculados también a mano: cargo fijo / 4 + consumo × puntos × días / total, a $1.000 para arriba.
  const casos = [
    {
      desde: '2026-04-30',
      hasta: '2026-06-30',
      total: 14800040,
      fijo: 3000000,
      gente: [
        ['Casa', '2026-04-01', 0, false],
        ['Casa', '2026-06-01', 1, true],
        ['Depto 2', '2026-04-01', 1, false],
      ],
      da: { 'Depto 1': 0, 'Depto 2': 5100000, Casa: 9700040 },
    },
    {
      desde: '2026-06-30',
      hasta: '2026-08-31',
      total: 20100030,
      fijo: 3600000,
      gente: [
        ['Casa', '2026-07-01', 2, true],
        ['Casa', '2026-08-01', 0, false],
        ['Depto 1', '2026-07-01', 1, false],
        ['Depto 2', '2026-04-01', 1, false],
      ],
      da: { 'Depto 1': 2200000, 'Depto 2': 6000000, Casa: 11900030 },
    },
  ] as const
  it.each(casos)('da los montos acordados ($desde)', ({ gente, da, ...caso }) => {
    const reglas = REGLAS.map((r) => ({ ...r, desde: '2026-01-01' }))
    const ocupacion = gente.map(([unidad, desde, personas, calefactor], i) => ({
      id: String(i),
      unidad,
      desde,
      personas,
      calefactor,
      notas: '',
    }))
    const { unidades } = repartirGas({ ...caso, reglas, ocupacion, redondeo: pesos(1000) })
    for (const [unidad, monto] of Object.entries(da)) expect(unidades[unidad]?.monto).toBe(monto)
  })
})
