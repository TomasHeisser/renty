import { useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAncho } from '../navegacion/useAncho.ts'

/*
 * Controlar saldos se abre sobre lo que se esté mirando. En la computadora queda al costado mientras se
 * recorre la app. En el teléfono es una hoja, y Atrás la cierra.
 */
let abierto = false
const oyentes = new Set<() => void>()
function poner(nuevo: boolean) {
  abierto = nuevo
  for (const oyente of oyentes) oyente()
}

export function useSaldosAbierto() {
  const ancho = useAncho()
  const { state } = useLocation()
  const enPanel = useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    () => abierto,
  )
  return ancho ? enPanel : Boolean(state?.saldos)
}

export function useAbrirSaldos() {
  const ancho = useAncho()
  const navegar = useNavigate()
  const { pathname, search, state } = useLocation()
  return () => {
    if (ancho) poner(true)
    else if (!state?.saldos) {
      navegar({ pathname, search }, { state: { ...state, saldos: true } })
    }
  }
}

export function useCerrarSaldos() {
  const ancho = useAncho()
  const navegar = useNavigate()
  return () => (ancho ? poner(false) : navegar(-1))
}
