import { type Fecha, type Mes, mesDe, sumarMesesFecha } from './fechas.ts'
import { alPeso } from './plata.ts'
import type { Alquiler, Contrato, Datos } from './tipos.ts'

/** Cada cuántos meses se actualiza un alquiler. */
export const MESES_POR_AUMENTO = 4

type ConAlquileres = Pick<Datos, 'alquileres'>

/** Los montos de un contrato, del primero al último. */
export const historialDe = (datos: ConAlquileres, contrato: string): Alquiler[] =>
  datos.alquileres
    .filter((a) => a.contrato === contrato)
    .sort((a, b) => a.desde.localeCompare(b.desde))

/** Cuánto vale el alquiler de un mes. Así, un aumento nunca cambia los meses de antes. */
export function montoDelMes(datos: ConAlquileres, contrato: string, mes: Mes): number | null {
  const todos = historialDe(datos, contrato)
  const vigente = todos.findLast((a) => mesDe(a.desde) <= mes) ?? todos[0]
  return vigente?.monto ?? null
}

/** Medio mes es la mitad, al peso. */
export const alquilerDe = (monto: number, mitad = false) => (mitad ? alPeso(monto / 2) : monto)

/** Cuándo le toca el próximo aumento, si se actualiza por un índice. */
export function proximoAumento(datos: ConAlquileres, c: Contrato): Fecha | null {
  const ultimo = historialDe(datos, c.id).at(-1)
  return c.indice && ultimo ? sumarMesesFecha(ultimo.desde, MESES_POR_AUMENTO) : null
}
