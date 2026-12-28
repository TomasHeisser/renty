import { useSyncExternalStore } from 'react'

export type ContenidoAviso = {
  texto: string
  esError?: boolean
  accion?: { nombre: string; hacer: () => void }
}
/** Con un número propio: si se repite el mismo texto, es otro aviso y se vuelve a anunciar. */
type Abierto = ContenidoAviso & { id: number }

const VISIBLE_MS = 5000
// Más tiempo si hay algo para tocar, como Deshacer. Lo decidió Tomás.
const VISIBLE_CON_ACCION_MS = 10_000

let cuenta = 0
let abierto: Abierto | null = null
let reloj: ReturnType<typeof setTimeout> | undefined
const oyentes = new Set<() => void>()

function poner(aviso: Abierto | null) {
  abierto = aviso
  for (const oyente of oyentes) oyente()
}

/** Muestra un aviso breve. Los errores quedan hasta que se cierran, para que no pasen inadvertidos. */
export function avisar(aviso: ContenidoAviso) {
  cuenta += 1
  poner({ ...aviso, id: cuenta })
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
  poner(null)
}

export const useAviso = () =>
  useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    () => abierto,
  )
