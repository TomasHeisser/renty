import { useState } from 'react'

/** Lo que quedó abierto, elegido o a medio escribir. Vive en memoria: al cerrar Renty se olvida. */
const recordado = new Map<string, unknown>()

export const recordar = (clave: string, valor: unknown) => recordado.set(clave, valor)
export const recordadoEn = <T>(clave: string) => recordado.get(clave) as T | undefined
export const olvidar = (clave: string) => recordado.delete(clave)
export const olvidarTodo = () => recordado.clear()

const PARA_RECARGAR = 'renty:escrito'
/** Lo que cada formulario abierto tiene a medio escribir. */
const abiertos = new Set<() => [clave: string, valor: unknown] | null>()

export const seguirEscrito = (leer: () => [string, unknown] | null) => {
  abiertos.add(leer)
  return () => void abiertos.delete(leer)
}

/** Antes de recargar para actualizar Renty: lo que se está escribiendo se recupera al volver. */
export function dejarParaRecargar() {
  const escrito = [...abiertos].map((leer) => leer()).filter((x) => x !== null)
  if (escrito.length) sessionStorage.setItem(PARA_RECARGAR, JSON.stringify(escrito))
}

export function recuperar() {
  try {
    const escrito = sessionStorage.getItem(PARA_RECARGAR)
    sessionStorage.removeItem(PARA_RECARGAR)
    for (const [clave, valor] of JSON.parse(escrito ?? '[]')) recordar(clave, valor)
  } catch {
    // El navegador no deja guardar nada: se sigue sin eso.
  }
}

/** Como `useState`, pero al volver a la pantalla sigue igual. */
export function useRecordado<T>(clave: string, inicial: T): [T, (valor: T) => void] {
  const [valor, poner] = useState(() =>
    recordado.has(clave) ? (recordado.get(clave) as T) : inicial,
  )
  return [
    valor,
    (nuevo) => {
      recordado.set(clave, nuevo)
      poner(nuevo)
    },
  ]
}
