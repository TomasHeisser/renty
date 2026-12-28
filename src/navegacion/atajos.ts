import { useEffect, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { desdeAca } from './Volver.tsx'

const CLAVE = 'renty:atajos'
const oyentes = new Set<() => void>()

/** La preferencia es de este dispositivo: no se sincroniza. */
let activos = localStorage.getItem(CLAVE) !== 'no'

/** Las letras se pueden apagar: a quien dicta o tiembla se le activarían solas. */
export function ponerAtajos(nuevo: boolean) {
  activos = nuevo
  if (nuevo) localStorage.removeItem(CLAVE)
  else localStorage.setItem(CLAVE, 'no')
  for (const oyente of oyentes) oyente()
}

export const useAtajosActivos = () =>
  useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    () => activos,
  )

/** Lo que se tarda en pasar de una fila a otra: al recorrerlas rápido se abre solo la última. */
const PAUSA_MS = 120

const esCampo = (donde: EventTarget | null) =>
  donde instanceof HTMLElement && donde.matches('input, textarea, select')
const esTexto = (donde: EventTarget | null) =>
  esCampo(donde) && !(donde as HTMLElement).matches('[type="radio"], [type="checkbox"], select')

/** N carga, / busca, Esc cierra lo abierto, y las flechas recorren la lista que está al lado. */
export function useAtajos() {
  const navegar = useNavigate()
  const { pathname, state } = useLocation()
  const conLetras = useAtajosActivos()

  useEffect(() => {
    function apretar(evento: KeyboardEvent) {
      const { key, target, defaultPrevented, isComposing } = evento
      if (defaultPrevented || isComposing || evento.metaKey || evento.ctrlKey || evento.altKey) {
        return
      }
      if (key === 'Escape') {
        // La primera vez solo sale del campo, para no perder lo escrito sin querer.
        if (esTexto(target)) (target as HTMLElement).blur()
        else document.querySelector<HTMLElement>('[data-cerrar]')?.click()
      } else if ((key === 'ArrowDown' || key === 'ArrowUp') && !esCampo(target)) {
        if (recorrer(key === 'ArrowDown' ? 1 : -1)) evento.preventDefault()
      } else if (conLetras && !esTexto(target)) {
        if (key.toLowerCase() === 'n' && pathname !== '/cargar') {
          evento.preventDefault()
          navegar('/cargar', { state: { ...state, ...desdeAca } })
        } else if (key === '/') {
          evento.preventDefault()
          const campo = document.querySelector<HTMLElement>('input[type="search"]')
          if (campo) campo.focus()
          else navegar('/movimientos', { state: { buscar: true } })
        }
      }
    }
    window.addEventListener('keydown', apretar)
    return () => window.removeEventListener('keydown', apretar)
  }, [navegar, pathname, state, conLetras])
}

let abriendo: ReturnType<typeof setTimeout> | undefined

function recorrer(paso: number): boolean {
  const filas = [...document.querySelectorAll<HTMLElement>('[data-dos] [data-fila]')]
  if (filas.length === 0) return false
  const enFoco = filas.indexOf(document.activeElement as HTMLElement)
  const actual = enFoco >= 0 ? enFoco : filas.findIndex((f) => f.ariaCurrent === 'true')
  const siguiente = filas[actual < 0 ? 0 : actual + paso]
  if (siguiente) {
    siguiente.focus({ preventScroll: true })
    siguiente.scrollIntoView({ block: 'nearest' })
    clearTimeout(abriendo)
    abriendo = setTimeout(() => siguiente.isConnected && siguiente.click(), PAUSA_MS)
  }
  return true
}
