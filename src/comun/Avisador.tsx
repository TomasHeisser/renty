import { IconX } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import styles from './Avisador.module.css'
import {
  cerrarAviso,
  cerrarPerdido,
  frenarAviso,
  seguirAviso,
  useAviso,
  usePerdido,
} from './avisos.ts'
import { useDeslizar } from './deslizar.ts'

export const Avisador = () => (
  <>
    <Uno aviso={usePerdido()} cerrar={cerrarPerdido} />
    <Uno aviso={useAviso()} cerrar={cerrarAviso} />
  </>
)

function Uno({ aviso, cerrar }: { aviso: ReturnType<typeof useAviso>; cerrar: () => void }) {
  // El último sigue dibujado al cerrarse, para que se vaya de a poco y no de golpe.
  const [ultimo, setUltimo] = useState(aviso)
  if (aviso && aviso !== ultimo) setUltimo(aviso)
  const deslizar = useDeslizar(cerrar)

  // Al cambiar de aplicación, el aviso espera: si no, Deshacer desaparecería sin haberlo visto.
  useEffect(() => {
    const alCambiar = () => (document.hidden ? frenarAviso() : seguirAviso())
    document.addEventListener('visibilitychange', alCambiar)
    return () => document.removeEventListener('visibilitychange', alCambiar)
  }, [])

  function hacer() {
    cerrar()
    aviso?.accion?.hacer()
  }

  return (
    // El contenedor existe siempre, para que los lectores de pantalla anuncien el aviso.
    <div role="status">
      {ultimo && (
        // biome-ignore lint/a11y/noStaticElementInteractions: deslizarlo es un atajo. Para cerrarlo está su botón.
        <div
          key={ultimo.id}
          className={`${styles.aviso} ${ultimo.esError ? styles.error : ''}`}
          aria-hidden={!aviso}
          inert={!aviso}
          {...deslizar}
          onPointerEnter={frenarAviso}
          onPointerLeave={seguirAviso}
          onFocus={frenarAviso}
          onBlur={seguirAviso}
        >
          <span className={styles.texto}>{ultimo.texto}</span>
          {ultimo.accion && (
            <button type="button" className={styles.accion} onClick={hacer}>
              {ultimo.accion.nombre}
            </button>
          )}
          <button
            type="button"
            className={styles.cerrar}
            aria-label="Cerrar aviso"
            onClick={cerrar}
          >
            <IconX aria-hidden="true" size={20} />
          </button>
        </div>
      )}
    </div>
  )
}
