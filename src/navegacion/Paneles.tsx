import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type Location, Routes, useLocation } from 'react-router'
import { useAfuera } from '../comun/useAfuera.ts'
import styles from './Paneles.module.css'
import { ContextoPanel } from './panel.ts'
import { esDetalle, esHoja, esTarea, seccionDe } from './rutas.ts'
import { useAncho } from './useAncho.ts'
import { useVolver } from './Volver.tsx'

/** Lo que queda atrás de un detalle: lo último que se vio, si corresponde. */
function listaPara(actual: Location, ultima: Location): Location {
  const { pathname } = actual
  const sirve =
    !esDetalle(ultima.pathname) &&
    // Desde Inicio o la búsqueda también se abre un movimiento, y se vuelve ahí.
    (esTarea(pathname) || esHoja(pathname) || seccionDe(ultima.pathname) === seccionDe(pathname))
  if (sirve) return ultima
  const ruta = esTarea(pathname) ? '/' : seccionDe(pathname)
  return { ...actual, pathname: ruta, search: '', state: null, key: ruta }
}

/**
 * Las pantallas. En la computadora, el detalle se abre al lado de lo que se estaba mirando; en el
 * teléfono lo reemplaza, o sube desde abajo si es corto. Son las mismas direcciones, así que Volver y
 * los enlaces funcionan igual en los dos.
 */
export function Paneles({ children }: { children: ReactNode }) {
  const actual = useLocation()
  const ancho = useAncho()
  const [ultima, setUltima] = useState(actual)
  const { pathname } = actual
  if (!esDetalle(pathname) && ultima !== actual) setUltima(actual)

  const alLado = ancho && esDetalle(pathname)
  const hoja = !ancho && esHoja(pathname)
  const abierto = alLado || hoja ? pathname : undefined
  useVolverALaFila(abierto)

  return (
    <div className={alLado ? styles.dos : undefined} data-dos={alLado || undefined}>
      <ContextoPanel value={abierto ? { lugar: 'lista', abierto } : {}}>
        <div inert={hoja} className={styles.lista}>
          <Routes location={abierto ? listaPara(actual, ultima) : actual}>{children}</Routes>
        </div>
      </ContextoPanel>
      {alLado && (
        <div className={styles.detalle}>
          <ContextoPanel value={{ lugar: 'detalle' }}>
            {/* Con otra clave, cada detalle empieza de cero. */}
            <Routes key={pathname}>{children}</Routes>
          </ContextoPanel>
        </div>
      )}
      {hoja && (
        <Hoja>
          <ContextoPanel value={{ lugar: 'hoja' }}>
            <Routes key={pathname}>{children}</Routes>
          </ContextoPanel>
        </Hoja>
      )}
    </div>
  )
}

function Hoja({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const volver = useVolver(seccionDe(pathname))
  const caja = useRef<HTMLDivElement>(null)
  const afuera = useAfuera(volver)
  // El foco entra a la hoja: lo de atrás no se puede usar mientras está abierta.
  useEffect(() => {
    // Si ya se tocó un campo, el foco se queda ahí.
    if (!caja.current?.contains(document.activeElement))
      caja.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div className={styles.velo}>
      <button
        type="button"
        tabIndex={-1}
        className={styles.afuera}
        aria-hidden="true"
        onClick={afuera}
      />
      <div
        ref={caja}
        className={styles.hoja}
        role="dialog"
        aria-modal="true"
        aria-label="Editar"
        tabIndex={-1}
        data-hoja
      >
        {children}
      </div>
    </div>
  )
}

/** Al cerrar un detalle, el foco vuelve a su fila: desde ahí se sigue con el teclado. */
function useVolverALaFila(abierto: string | undefined) {
  const antes = useRef<string>(undefined)
  useEffect(() => {
    const cerrado = antes.current
    antes.current = abierto
    if (!cerrado || abierto || document.activeElement !== document.body) return
    document
      .querySelector<HTMLElement>(`a[href="${CSS.escape(cerrado)}"]`)
      ?.focus({ preventScroll: true })
  }, [abierto])
}
