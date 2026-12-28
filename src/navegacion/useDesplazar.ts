import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router'
import { usePanel } from './panel.ts'

/** Hasta dónde se había bajado en cada pantalla visitada. */
const lugares = new Map<string, number>()

/** Cuánto se espera a que lleguen los datos para volver al lugar. */
const PACIENCIA_MS = 1000

/**
 * Una pantalla nueva empieza desde arriba, y al volver se queda donde estaba. El navegador lo intenta
 * antes de que la lista tenga sus datos, cuando todavía no hay a dónde bajar.
 */
export function useDesplazar() {
  const { key, pathname } = useLocation()
  // La hoja y el detalle tienen su propio desplazamiento, y lo de atrás se queda donde está.
  const propia = usePanel().lugar === undefined

  // biome-ignore lint/correctness/useExhaustiveDependencies: cambiar de mes no cambia de pantalla.
  useLayoutEffect(() => {
    if (!propia) return
    // Cada visita tiene su clave: si ya hay un lugar con esa, es que se está volviendo.
    return bajarCuandoSePueda(lugares.get(key) ?? 0)
  }, [pathname])

  useLayoutEffect(() => {
    if (!propia) return
    const recordar = () => lugares.set(key, window.scrollY)
    window.addEventListener('scroll', recordar, { passive: true })
    return () => window.removeEventListener('scroll', recordar)
  }, [key, propia])
}

/** Baja en cuanto el contenido alcanza, salvo que mientras tanto se empiece a usar la pantalla. */
function bajarCuandoSePueda(hasta: number) {
  const llegar = () => {
    if (window.scrollY !== hasta) window.scrollTo(0, hasta)
    return Math.abs(window.scrollY - hasta) <= 1
  }
  if (llegar()) return

  const usar = ['pointerdown', 'wheel', 'keydown']
  const parar = () => {
    mirador.disconnect()
    clearTimeout(reloj)
    for (const tipo of usar) window.removeEventListener(tipo, parar)
  }
  const mirador = new ResizeObserver(() => llegar() && parar())
  mirador.observe(document.body)
  const reloj = setTimeout(parar, PACIENCIA_MS)
  for (const tipo of usar) window.addEventListener(tipo, parar)
  return parar
}

/** Sube al principio, sin desplazamiento si se prefiere menos movimiento. */
export function subir() {
  if (window.scrollY === 0) return
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: quieto ? 'instant' : 'smooth' })
}
