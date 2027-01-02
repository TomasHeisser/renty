// Los montos se guardan en centavos enteros, para que las sumas den exacto.

export const PESO = 100
/** Menos de 50 centavos de diferencia no es una diferencia. */
export const TOLERANCIA = 50

export const pesos = (n: number) => Math.round(n * PESO)

const miles = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.')

/** `$1.234.567`, o `$1.234.567,50` si tiene centavos. */
export function plata(centavos: number): string {
  const total = Math.round(Math.abs(centavos))
  const resto = total % PESO
  const signo = centavos < 0 && total > 0 ? '−' : ''
  const cola = resto ? `,${String(resto).padStart(2, '0')}` : ''
  return `${signo}$${miles(Math.floor(total / PESO))}${cola}`
}

/** Redondeado al peso: `$1.234.568`. Es como se muestra casi todo. */
export const plataEntera = (centavos: number) => plata(Math.round(centavos / PESO) * PESO)

/** `+$500` o `−$500`. */
export const conSigno = (centavos: number) => `${centavos > 0 ? '+' : ''}${plataEntera(centavos)}`

export const redondearArriba = (centavos: number, paso: number) =>
  Math.ceil(centavos / paso - 1e-9) * paso
export const redondearCerca = (centavos: number, paso: number) => Math.round(centavos / paso) * paso
export const alPeso = (centavos: number) => redondearCerca(centavos, PESO)

/** Un monto escrito a mano, en centavos y redondeado al peso. `null` si no se entiende. */
export function leerPlata(texto: string): number | null {
  const exacto = leerPlataExacta(texto)
  return exacto === null ? null : alPeso(exacto)
}

/** Lo mismo, con sus centavos: para los montos de una boleta. */
export function leerPlataExacta(texto: string): number | null {
  const limpio = texto.replace(/[$\s]/g, '')
  const partes =
    /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{0,2}))?$/.exec(limpio) ??
    // Algunos teclados de iPhone solo traen punto: con uno o dos números después, son centavos.
    /^(\d{1,3}(?:\.\d{3})+|\d+)\.(\d{1,2})$/.exec(limpio)
  if (!partes?.[1]) return null
  const total =
    Number(partes[1].replaceAll('.', '')) * PESO + Number((partes[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(total) ? total : null
}

export const NO_SE_ENTIENDE = 'No se entiende el monto.'
/** Hay algo escrito y no es un monto. Un campo vacío, en cambio, es que no tiene. */
export const esIlegible = (texto: string) => texto.trim() !== '' && leerPlataExacta(texto) === null

/** El monto como se escribe en un campo: `12.500` o `12.500,50`. */
export const plataEnCampo = (centavos: number) => plata(centavos).replace('$', '')

/** Separa los miles mientras se escribe. */
export function separarMiles(texto: string, antes: string): string {
  if (!/^[\d.]*\d[\d.]*(,\d{0,2})?$/.test(texto)) return texto
  const borrando = texto.length < antes.length && /^\d{1,3}(\.\d{3})*(,\d{0,2})?$/.test(antes)
  // Un punto recién escrito se respeta: todavía no se sabe si separa miles o centavos.
  if (!borrando && /\.\d{0,2}$/.test(texto)) return texto
  const [enteros = '', ...cola] = texto.split(',')
  const numeros = enteros.replaceAll('.', '').replace(/^0+(?=\d)/, '')
  return [miles2(numeros), ...cola].join(',')
}
const miles2 = (digitos: string) => digitos.replace(/\B(?=(\d{3})+$)/g, '.')
