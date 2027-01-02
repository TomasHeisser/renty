import { useSyncExternalStore } from 'react'

export type ContenidoAviso = {
  texto: string
  esError?: boolean
  /** Algo que ya se había dado por guardado y no quedó: no lo tapa ningún otro aviso. */
  queda?: boolean
  accion?: { nombre: string; hacer: () => void }
}
/** Con un número propio: si se repite el mismo texto, es otro aviso y se vuelve a anunciar. */
type Abierto = ContenidoAviso & { id: number }

const VISIBLE_MS = 5000
// Más tiempo si hay algo para tocar, como Deshacer. Lo decidió Tomás.
const VISIBLE_CON_ACCION_MS = 10_000

let cuenta = 0
let abierto: Abierto | null = null
let perdido: Abierto | null = null
let reloj: ReturnType<typeof setTimeout> | undefined
const oyentes = new Set<() => void>()

const anunciar = () => {
  for (const oyente of oyentes) oyente()
}

/** Muestra un aviso breve. Los errores quedan hasta que se cierran, para que no pasen inadvertidos. */
export function avisar(aviso: ContenidoAviso) {
  cuenta += 1
  const nuevo = { ...aviso, id: cuenta }
  if (aviso.queda) {
    // Si se pierden varios, se ven todos juntos.
    if (perdido) nuevo.texto = `${perdido.texto}\n${aviso.texto}`
    perdido = { ...nuevo, esError: true }
  } else abierto = nuevo
  anunciar()
  seguirAviso()
}

/** Mientras se lo está leyendo o por tocar, el aviso no se va. */
export const frenarAviso = () => clearTimeout(reloj)

export function seguirAviso() {
  clearTimeout(reloj)
  if (abierto && !abierto.esError) {
    reloj = setTimeout(cerrarAviso, abierto.accion ? VISIBLE_CON_ACCION_MS : VISIBLE_MS)
  }
}

export function cerrarAviso() {
  clearTimeout(reloj)
  abierto = null
  anunciar()
}

export function cerrarPerdido() {
  perdido = null
  anunciar()
}

/** El error que se acaba de mostrar, para decirlo en otro lado: el aviso se cierra. */
export function tomarError(): string {
  const texto = abierto?.esError ? abierto.texto : ''
  if (texto) cerrarAviso()
  return texto
}

const suscribir = (oyente: () => void) => {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}
export const useAviso = () => useSyncExternalStore(suscribir, () => abierto)
export const usePerdido = () => useSyncExternalStore(suscribir, () => perdido)
