import { useSyncExternalStore } from 'react'

export type Tema = 'auto' | 'claro' | 'oscuro'
export const TEMAS: [Tema, string][] = [
  ['auto', 'Automático'],
  ['claro', 'Claro'],
  ['oscuro', 'Oscuro'],
]

const CLAVE = 'renty:tema'
const oyentes = new Set<() => void>()

const leer = (): Tema => {
  const guardado = localStorage.getItem(CLAVE)
  return guardado === 'claro' || guardado === 'oscuro' ? guardado : 'auto'
}

/** La preferencia es de este dispositivo: no se sincroniza. */
let tema = leer()

/** Los colores salen de `light-dark()`, así que alcanza con decir qué modo usa la página. */
export function aplicarTema() {
  const raiz = document.documentElement
  if (tema === 'auto') delete raiz.dataset.tema
  else raiz.dataset.tema = tema

  // La franja de la hora y la batería usa la etiqueta del modo elegido, y no la del dispositivo.
  for (const [modo, nombre] of [
    ['claro', 'light'],
    ['oscuro', 'dark'],
  ] as const) {
    const media =
      tema === 'auto' ? `(prefers-color-scheme: ${nombre})` : modo === tema ? 'all' : 'not all'
    document.querySelector(`meta[data-modo="${modo}"]`)?.setAttribute('media', media)
  }
}

export function ponerTema(nuevo: Tema) {
  tema = nuevo
  if (nuevo === 'auto') localStorage.removeItem(CLAVE)
  else localStorage.setItem(CLAVE, nuevo)
  aplicarTema()
  for (const oyente of oyentes) oyente()
}

export const useTema = (): Tema =>
  useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    () => tema,
  )
