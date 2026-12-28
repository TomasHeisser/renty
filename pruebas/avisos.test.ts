import { describe, expect, it } from 'vitest'
import { avisosDelServicio } from '../src/dominio/avisos.ts'

describe('lo que trabaja por detrás', () => {
  const hora = 3_600_000
  const ids = (mail: number, respaldo: number) =>
    avisosDelServicio(
      { mail: { cuando: -mail * hora }, respaldo: { cuando: -respaldo * hora } },
      0,
    ).map((a) => a.id)
  it('avisa si hace rato que no lee el mail o no hace el respaldo', () => {
    expect(ids(23, 71)).toEqual([])
    expect(ids(25, 73)).toEqual(['sin-mail', 'sin-respaldo'])
    expect(avisosDelServicio({}, 0)).toEqual([])
  })
})
