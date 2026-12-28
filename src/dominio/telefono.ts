// Las características de 2 y 3 dígitos. Las demás son de 4.
const CORTAS = new Set(
  (
    '11 220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 298 299 336 341 342 343 345 ' +
    '348 351 353 358 362 364 370 376 379 380 381 383 385 387 388'
  ).split(' '),
)

/**
 * Un celular argentino como `+54 9 342 5123456`, se escriba como se escriba. La característica es la
 * que separó quien lo escribió o, si lo puso todo junto, la que corresponde. Si no son diez dígitos,
 * queda igual.
 */
export function normalizarTelefono(texto: string): string {
  const original = texto.trim()
  let grupos = original.split(/\D+/).filter(Boolean)
  const sacar = (cuantos: number) => {
    let n = cuantos
    grupos = grupos.flatMap((g) => {
      const quita = Math.min(n, g.length)
      n -= quita
      return g.length > quita ? [g.slice(quita)] : []
    })
  }
  const digitos = () => grupos.join('')
  if (digitos().startsWith('54')) sacar(2)
  if (digitos().length === 11 && digitos().startsWith('9')) sacar(1)
  if (digitos().length === 11 && digitos().startsWith('0')) sacar(1)
  const numero = digitos()
  if (numero.length !== 10) return original
  const separada = grupos.length > 1 ? (grupos[0]?.length ?? 0) : 0
  const segura = separada === 3 || separada === 4 || (separada === 2 && numero.startsWith('11'))
  const largo = segura
    ? separada
    : CORTAS.has(numero.slice(0, 2))
      ? 2
      : CORTAS.has(numero.slice(0, 3))
        ? 3
        : 4
  return `+54 9 ${numero.slice(0, largo)} ${numero.slice(largo)}`
}

export function problemaDeTelefono(texto: string): string {
  const digitos = texto.replace(/\D/g, '').length
  return digitos > 3 && digitos < 8 ? 'Parece incompleto: escribilo con la característica.' : ''
}

/** El enlace que abre WhatsApp con un mensaje ya escrito. */
export const enlaceDeWhatsApp = (telefono: string, texto: string) =>
  `https://wa.me/${telefono.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`
