import { IconArrowLeft, IconX } from '@tabler/icons-react'
import type { MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import styles from './Pagina.module.css'

/**
 * Va en todo enlace que lleva a otra pantalla, salvo los de la barra: ahí se cambia de sección, y no
 * hay a dónde volver. Con esto aparece Volver, que regresa a donde se estaba.
 */
export const desdeAca = { desdeRenty: true }

/** Vuelve a donde se estaba. Si la pantalla se abrió directo, va a la sección a la que pertenece. */
export function useVolver(seccion: string) {
  const { state } = useLocation()
  const navegar = useNavigate()
  return () => (state?.desdeRenty ? navegar(-1) : navegar(seccion, { replace: true }))
}

export function Volver({ a, esCruz = false }: { a: string; esCruz?: boolean }) {
  const volver = useVolver(a)
  function ir(evento: MouseEvent) {
    if (evento.metaKey || evento.ctrlKey) return
    evento.preventDefault()
    volver()
  }
  return (
    <Link
      to={a}
      className={`${styles.accion} ${styles.volver} pressable`}
      aria-label={esCruz ? 'Cerrar' : 'Volver'}
      data-cerrar={esCruz || undefined}
      onClick={ir}
    >
      {esCruz ? <IconX aria-hidden="true" /> : <IconArrowLeft aria-hidden="true" />}
    </Link>
  )
}
