import { type MouseEvent, useEffect, useRef } from 'react'

const RECIEN_ABIERTA_MS = 320

/** Tocar afuera cierra, salvo mientras se abre: si no, un doble toque la abriría y la cerraría. */
export function useAfuera(cerrar: () => void) {
  const abierta = useRef(0)
  useEffect(() => {
    abierta.current = performance.now()
  }, [])
  return ({ timeStamp }: MouseEvent) => {
    if (timeStamp - abierta.current > RECIEN_ABIERTA_MS) cerrar()
  }
}
