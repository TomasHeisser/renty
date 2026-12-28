import { useSyncExternalStore } from 'react'

/** Entran el menú, una lista y su detalle. Un teléfono horizontal es ancho, pero muy bajo. */
const consulta = () => window.matchMedia?.('(width >= 64rem) and (height >= 30rem)')

function suscribir(oyente: () => void) {
  const media = consulta()
  media?.addEventListener('change', oyente)
  return () => media?.removeEventListener('change', oyente)
}

export const useAncho = () => useSyncExternalStore(suscribir, () => consulta()?.matches ?? false)
