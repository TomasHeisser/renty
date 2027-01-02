import { useSyncExternalStore } from 'react'

const DURA_MS = 1400
const oyentes = new Set<() => void>()
let reciente = false
let reloj: ReturnType<typeof setTimeout> | undefined

const poner = (valor: boolean) => {
  reciente = valor
  for (const avisar of oyentes) avisar()
}

/** Se acaba de cargar algo: el botón + lo confirma con una tilde. */
export function marcarCargado() {
  clearTimeout(reloj)
  poner(true)
  reloj = setTimeout(() => poner(false), DURA_MS)
}

const escuchar = (avisar: () => void) => {
  oyentes.add(avisar)
  return () => oyentes.delete(avisar)
}
export const useRecienCargado = () => useSyncExternalStore(escuchar, () => reciente)
