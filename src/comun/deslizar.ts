import { type PointerEvent, useRef } from 'react'

/** Recién con este recorrido es un deslizamiento: antes puede ser un toque a un botón. */
const MIN_PX = 8
/** Cuánto hay que correrlo para que se cierre, o a qué velocidad, en píxeles por milisegundo. */
const LEJOS_PX = 28
const RAPIDO = 0.3
/** Si el dedo se quedó quieto antes de soltar, la velocidad que traía ya no cuenta. */
const QUIETO_MS = 80

type Arrastre = { id: number; desde: number; ultimo: number; cuando: number; velocidad: number }

/** Deja descartar un aviso deslizándolo hacia arriba: sigue al dedo y, si no se lo sube, vuelve. */
export function useDeslizar(alDescartar: () => void) {
  const arrastre = useRef<Arrastre | undefined>(undefined)
  const moviendo = useRef(false)

  function terminar(evento: PointerEvent<HTMLElement>, puede: boolean) {
    const { style } = evento.currentTarget
    const actual = arrastre.current
    arrastre.current = undefined
    if (!actual || !moviendo.current) return
    moviendo.current = false
    style.transition = ''
    const recorrido = actual.desde - evento.clientY
    const deGolpe = actual.velocidad > RAPIDO && evento.timeStamp - actual.cuando < QUIETO_MS
    if (puede && recorrido > 0 && (recorrido > LEJOS_PX || deGolpe)) {
      // Sigue para el mismo lado, en lugar de volver antes de irse.
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        style.transform = 'translateY(-150%)'
      }
      alDescartar()
    } else style.transform = ''
  }

  return {
    onPointerDown: ({ isPrimary, pointerId, clientY, timeStamp }: PointerEvent<HTMLElement>) => {
      if (!isPrimary) return
      arrastre.current = {
        id: pointerId,
        desde: clientY,
        ultimo: clientY,
        cuando: timeStamp,
        velocidad: 0,
      }
    },
    onPointerMove: (evento: PointerEvent<HTMLElement>) => {
      const actual = arrastre.current
      if (actual?.id !== evento.pointerId) return
      const corrido = evento.clientY - actual.desde
      if (!moviendo.current) {
        if (Math.abs(corrido) < MIN_PX) return
        moviendo.current = true
        // A partir de acá el toque es del aviso: al soltar no se aprieta ningún botón.
        evento.currentTarget.setPointerCapture(evento.pointerId)
        evento.currentTarget.style.transition = 'none'
      }
      const pasaron = evento.timeStamp - actual.cuando
      if (pasaron > 0) actual.velocidad = (actual.ultimo - evento.clientY) / pasaron
      Object.assign(actual, { ultimo: evento.clientY, cuando: evento.timeStamp })
      // Hacia abajo no va a ningún lado: ofrece resistencia.
      evento.currentTarget.style.transform = `translateY(${corrido < 0 ? corrido : corrido / 5}px)`
    },
    onPointerUp: (evento: PointerEvent<HTMLElement>) => terminar(evento, true),
    onPointerCancel: (evento: PointerEvent<HTMLElement>) => terminar(evento, false),
  }
}
