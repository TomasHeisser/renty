import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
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
        <Hoja atras={ultima.pathname}>
          <ContextoPanel value={{ lugar: 'hoja' }}>
            <Routes key={pathname}>{children}</Routes>
          </ContextoPanel>
        </Hoja>
      )}
    </div>
  )
}

function Hoja({ atras, children }: { atras: string; children: ReactNode }) {
  const { pathname } = useLocation()
  const volver = useVolver(seccionDe(pathname))
  const caja = useRef<HTMLDivElement>(null)
  const velo = useRef<HTMLDivElement>(null)
  useSalida(velo, atras)
  const afuera = useAfuera(volver)
  // El foco entra a la hoja: lo de atrás no se puede usar mientras está abierta.
  useEffect(() => {
    // Si ya se tocó un campo, el foco se queda ahí.
    if (!caja.current?.contains(document.activeElement))
      caja.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div ref={velo} className={styles.velo}>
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

const SALE_MS = 220

/**
 * Al cerrar la hoja, baja una copia quieta de lo que se veía: el formulario ya no está, así que no puede
 * tocar lo que quedó sin guardar. Solo si se vuelve a lo que estaba atrás.
 */
function useSalida(velo: RefObject<HTMLDivElement | null>, atras: string) {
  const destino = useRef(atras)
  useLayoutEffect(() => {
    destino.current = atras
  }, [atras])
  useLayoutEffect(() => {
    const original = velo.current
    // Si se vuelve a abrir enseguida, la que estaba bajando no queda encima.
    document.querySelector('[data-sale]')?.remove()
    return () => {
      if (!original || window.location.pathname !== destino.current) return
      const copia = original.cloneNode(true) as HTMLElement
      for (const e of copia.querySelectorAll('[id], [name], [data-hoja]')) {
        for (const atributo of ['id', 'name', 'data-hoja']) e.removeAttribute(atributo)
      }
      copia.dataset.sale = ''
      copia.inert = true
      copia.setAttribute('aria-hidden', 'true')
      const bajado = original.querySelector('[data-hoja]')?.scrollTop ?? 0
      document.body.append(copia)
      if (copia.lastElementChild) copia.lastElementChild.scrollTop = bajado
      setTimeout(() => copia.remove(), SALE_MS)
    }
  }, [velo])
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
