import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'

/** Cuánto hay que recorrer en un sentido para que cuente: un dedo que tiembla no la mueve. */
const RECORRIDO_PX = 14
/** Cerca del principio la barra siempre está completa. */
const ARRIBA_PX = 24

/** Si la barra de abajo va achicada: se achica al bajar y vuelve al subir o al cambiar de pantalla. */
export function useAchicar() {
  const { pathname } = useLocation()
  const [chica, setChica] = useState(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: cada pantalla empieza con la barra completa.
  useEffect(() => {
    setChica(false)
    let ultimo = window.scrollY
    let giro = ultimo
    let bajando = false

    const seguir = () => {
      // En iPhone el contenido rebota en los extremos: ese ida y vuelta no es bajar ni subir.
      const fin = document.documentElement.scrollHeight - window.innerHeight
      const y = Math.max(0, Math.min(window.scrollY, fin))
      // Volver al lugar donde se estaba es un salto, no un recorrido.
      const salto = Math.abs(y - ultimo) > window.innerHeight / 2
      if (salto || y > ultimo !== bajando) {
        bajando = y > ultimo
        giro = salto ? y : ultimo
      }
      ultimo = y
      if (y < ARRIBA_PX) setChica(false)
      else if (Math.abs(y - giro) > RECORRIDO_PX) setChica(bajando)
    }
    window.addEventListener('scroll', seguir, { passive: true })
    return () => window.removeEventListener('scroll', seguir)
  }, [pathname])

  return chica
}
