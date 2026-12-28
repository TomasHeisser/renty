import { aplicar } from '../src/dominio/contratos.ts'
import type { Datos, Plan } from '../src/dominio/tipos.ts'

export const HOY = '2026-12-20'
export const hacer = (datos: Datos, plan: Plan) => aplicar(datos, plan.cambios)
export const mov = (datos: Datos, id: string) => {
  const m = datos.movimientos.find((x) => x.id === id)
  if (!m) throw new Error(`Falta ${id}`)
  return m
}
export const sinOrden = (datos: Datos) =>
  JSON.stringify(
    Object.entries(datos).map(([k, v]) => [
      k,
      Array.isArray(v) ? [...v].sort((a, b) => a.id.localeCompare(b.id)) : v,
    ]),
  )
