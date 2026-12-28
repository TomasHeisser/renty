import { useState } from 'react'

/** Lo que quedó abierto, elegido o a medio escribir. Vive en memoria: al cerrar Renty se olvida. */
const recordado = new Map<string, unknown>()

export const recordar = (clave: string, valor: unknown) => recordado.set(clave, valor)
export const recordadoEn = <T>(clave: string) => recordado.get(clave) as T | undefined
export const olvidar = (clave: string) => recordado.delete(clave)
export const olvidarTodo = () => recordado.clear()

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
