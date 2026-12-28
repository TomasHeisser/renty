import { useSyncExternalStore } from 'react'

const CLAVE = 'renty:ocultar-montos'
const oyentes = new Set<() => void>()

/** La preferencia es de este dispositivo: no se sincroniza. */
let ocultos = localStorage.getItem(CLAVE) === 'sí'

export function alternarMontos() {
  ocultos = !ocultos
  localStorage.setItem(CLAVE, ocultos ? 'sí' : 'no')
  for (const oyente of oyentes) oyente()
}

export const useMontosOcultos = () =>
  useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    () => ocultos,
  )
