import { IconCloudOff } from '@tabler/icons-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { useSinEnviar } from '../comun/sincronia.ts'
import styles from './Pagina.module.css'
import { usePanel } from './panel.ts'
import { ladoDesde } from './rutas.ts'
import { useDesplazar } from './useDesplazar.ts'
import { Volver } from './Volver.tsx'

type Props = {
  titulo: string
  /**
   * La sección a la que pertenece una pantalla interna, que siempre muestra Volver. Las demás lo
   * muestran solo si se llegó desde otra pantalla.
   */
  volver?: string
  /** Lo que va en lugar del título, como el mes que se mira. El título queda para los lectores. */
  cabeza?: ReactNode
  /**
   * Algo que se hace y se termina, como cargar un gasto. En el teléfono ocupa toda la pantalla, sin la
   * barra, y se sale con una cruz.
   */
  esTarea?: boolean
  /** Debajo del título, chico. */
  sub?: ReactNode
  acciones?: ReactNode
  children: ReactNode
}

// Sirve para distinguir un cambio de pantalla de la primera que se abre.
let ultimaRuta: string | undefined

/** Al cambiar de pantalla, el foco va al título: así un lector anuncia dónde se está. */
function useFocoEnTitulo(suelta: boolean) {
  const { pathname } = useLocation()
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // Al lado de su lista, el foco se queda en la fila: desde ahí se pasa a la siguiente.
    if (!suelta) return
    const cambio = ultimaRuta !== undefined && ultimaRuta !== pathname
    ultimaRuta = pathname
    // Si la pantalla ya puso el foco en un campo, se queda ahí.
    const main = titulo.current?.closest('main')
    if (cambio && !main?.contains(document.activeElement)) {
      titulo.current?.focus({ preventScroll: true })
    }
  }, [pathname, suelta])
  return titulo
}

/** Estructura común de cada pantalla: título, botones, sincronización y contenido. */
export function Pagina(props: Props) {
  const { titulo, volver, cabeza, esTarea = false, sub, acciones, children } = props
  const { lugar } = usePanel()
  const aparte = lugar === 'detalle' || lugar === 'hoja'
  // Se decide al entrar: lo que pase después no la vuelve a mover.
  const { pathname } = useLocation()
  const [lado] = useState(() => (aparte ? undefined : ladoDesde(ultimaRuta, pathname)))
  const h1 = useFocoEnTitulo(lugar === undefined)
  useDesplazar()
  const { state } = useLocation()
  const sinEnviar = useSinEnviar()

  useEffect(() => {
    const antes = document.title
    document.title = `${titulo} · Renty`
    // Al cerrar el detalle, la lista ya estaba y no vuelve a poner su nombre.
    return () => {
      if (aparte) document.title = antes
    }
  }, [titulo, aparte])

  const Raiz = aparte ? 'section' : 'main'
  const muestraVolver = lugar !== 'lista' && (volver || state?.desdeRenty)

  return (
    <Raiz
      className={styles.main}
      aria-label={aparte ? titulo : undefined}
      data-lugar={lugar}
      data-entra={lado}
      data-crece={(pathname === '/cargar' && !aparte) || undefined}
      data-tarea={(esTarea && !aparte) || undefined}
    >
      <header className={styles.cabeza}>
        {muestraVolver && !aparte && <Volver a={volver ?? '/'} esCruz={esTarea} />}
        <div className={cabeza ? 'visually-hidden' : styles.titulos}>
          <h1 ref={h1} tabIndex={-1}>
            {titulo}
          </h1>
          {sub && <p className={styles.sub}>{sub}</p>}
        </div>
        {cabeza}
        {acciones && <div className={styles.acciones}>{acciones}</div>}
        {aparte && <Volver a={volver ?? '/'} esCruz />}
      </header>
      {sinEnviar && !aparte && (
        <p className={styles.sinEnviar}>
          <IconCloudOff aria-hidden="true" size={18} />
          Hay cambios sin enviar. Se envían solos al volver la conexión.
        </p>
      )}
      {children}
    </Raiz>
  )
}
