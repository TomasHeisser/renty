import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { tomarError } from './avisos.ts'
import botones from './botones.module.css'
import styles from './Confirmar.module.css'

type Props = {
  titulo: string
  /** Qué va a pasar, un renglón por cosa. */
  detalle?: ReactNode[]
  /** Lo que hay que mirar bien antes de seguir. */
  atencion?: string | undefined
  accion: string
  peligro?: boolean
  alCerrar: () => void
  /** Termina en `true` si se guardó: ahí se cierra. Si no, queda abierta. */
  alConfirmar: () => Promise<boolean> | boolean
}

/**
 * La confirmación de lo delicado: cerrar un mes, cambiar un contrato. Lo de todos los días se guarda
 * directo y se puede deshacer.
 */
export function Confirmar(props: Props) {
  const { titulo, detalle = [], atencion, accion, peligro, alCerrar, alConfirmar } = props
  const dialogo = useRef<HTMLDialogElement>(null)
  const [ocupado, setOcupado] = useState(false)
  const [problema, setProblema] = useState('')
  const id = useId()

  useEffect(() => {
    const d = dialogo.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])

  async function confirmar() {
    setOcupado(true)
    setProblema('')
    const listo = await alConfirmar()
    setOcupado(false)
    if (listo) alCerrar()
    // El aviso de siempre queda detrás de esta ventana: se dice acá.
    else setProblema(tomarError())
  }

  return (
    <dialog
      ref={dialogo}
      className={styles.dialogo}
      aria-labelledby={id}
      onCancel={(evento) => {
        // Mientras guarda no se cierra: no se sabría si llegó.
        evento.preventDefault()
        if (!ocupado) alCerrar()
      }}
    >
      <h2 id={id}>{titulo}</h2>
      {detalle.length > 0 && (
        <ul className={styles.detalle}>
          {detalle.map((d, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: la lista no cambia mientras está abierta.
            <li key={i}>{d}</li>
          ))}
        </ul>
      )}
      {atencion && <p className={styles.atencion}>{atencion}</p>}
      <p role="alert" className={styles.problema}>
        {problema}
      </p>
      <div className={styles.botones}>
        <button
          type="button"
          className={peligro ? styles.peligro : botones.primary}
          disabled={ocupado}
          aria-busy={ocupado || undefined}
          onClick={confirmar}
        >
          {ocupado ? 'Guardando…' : accion}
        </button>
        <button type="button" className={botones.secondary} disabled={ocupado} onClick={alCerrar}>
          Cancelar
        </button>
      </div>
    </dialog>
  )
}
