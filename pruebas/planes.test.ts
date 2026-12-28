import { expect, it } from 'vitest'
import { ejemplo, vacio } from '../src/almacen/ejemplo.ts'
import { aceptar } from '../src/dominio/boletas.ts'
import { cerrar } from '../src/dominio/cierre.ts'
import { cobrar } from '../src/dominio/cobros.ts'
import { baja } from '../src/dominio/contratos.ts'
import { pesos } from '../src/dominio/plata.ts'
import { HOY, sinOrden } from './ayuda.ts'

it('ningún plan cambia los datos que recibe', () => {
  const d = ejemplo(HOY)
  const antes = sinOrden(d)
  cobrar(
    d,
    {
      persona: 'Pablo Sosa',
      ids: null,
      banco: pesos(30_000),
      efectivo: 0,
      fecha: HOY,
      descuentos: [],
    },
    HOY,
  )
  aceptar(d, ['b-agua1'])
  baja(d, 'c-uno', '2027-01-20', HOY)
  cerrar(
    d,
    { mes: '2026-12', real: { banco: 0, efectivo: 0 }, aunqueNoTermino: true, preparar: true },
    HOY,
  )
  expect(sinOrden(d)).toBe(antes)
  expect(vacio().movimientos).toEqual([])
})
