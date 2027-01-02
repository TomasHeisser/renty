import { IconChevronRight } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { Link, type To } from 'react-router'
import { useFila } from '../navegacion/panel.ts'
import { desdeAca } from '../navegacion/Volver.tsx'
import styles from './libro.module.css'

export { styles as libro }

const unir = (...clases: (string | false | undefined)[]) => clases.filter(Boolean).join(' ')

type GrupoProps = {
  titulo?: ReactNode
  /** El total de los renglones, en el borde donde terminan todos los montos. */
  total?: ReactNode
  tono?: Tono | undefined
  nota?: ReactNode
  children?: ReactNode
}
export type Tono = 'rojo' | 'naranja' | 'verde'

export function Grupo({ titulo, total, tono, nota, children }: GrupoProps) {
  return (
    <section className={styles.grupo}>
      {titulo && (
        <div className={styles.cabeza}>
          <h2>{titulo}</h2>
          {total !== undefined && (
            <span className={unir(styles.total, tono && styles[tono])}>{total}</span>
          )}
        </div>
      )}
      {children && <div className={styles.hoja}>{children}</div>}
      {nota && <p className={styles.nota}>{nota}</p>}
    </section>
  )
}

type RenglonProps = {
  icono?: ReactNode
  titulo: ReactNode
  sub?: ReactNode
  /** De qué color va lo de abajo. */
  tonoSub?: Tono | undefined
  cuanto?: ReactNode
  /** Debajo del monto, chico. */
  estado?: ReactNode
  tonoEstado?: Tono | undefined
  tono?: Tono | undefined
  /** `menor`: acompaña al de arriba. `suma`: el resultado. `principal`: lo más importante. */
  forma?: 'menor' | 'suma' | 'principal' | undefined
  apagado?: boolean
  tachado?: boolean
  a?: To
  estadoDeRuta?: object
  alTocar?: () => void
  flecha?: boolean
  deshabilitado?: boolean
}

/** Un renglón: qué a la izquierda, cuánto a la derecha. Lleva a otro lado si tiene a dónde. */
export function Renglon(props: RenglonProps) {
  const { titulo, sub, cuanto, estado, tono, forma, a, alTocar, flecha, estadoDeRuta } = props
  const clase = unir(
    styles.renglon,
    props.icono !== undefined && styles.conIcono,
    forma && styles[forma],
    props.apagado && styles.apagado,
    props.tachado && styles.tachado,
  )
  const adentro = (
    <>
      {props.icono}
      <span className={styles.que}>
        <span className={styles.titulo}>{titulo}</span>
        {sub && (
          <span className={unir(styles.sub, props.tonoSub && styles[props.tonoSub])}>{sub}</span>
        )}
      </span>
      {cuanto !== undefined && (
        <span className={unir(styles.cuanto, tono && styles[tono])}>
          {cuanto}
          {estado && (
            <small className={props.tonoEstado && styles[props.tonoEstado]}>{estado}</small>
          )}
        </span>
      )}
      {flecha && <IconChevronRight aria-hidden="true" size={18} className={styles.flecha} />}
    </>
  )
  if (a !== undefined) {
    return (
      <Enlace a={a} clase={clase} estado={estadoDeRuta}>
        {adentro}
      </Enlace>
    )
  }
  if (alTocar) {
    return (
      <button
        type="button"
        className={`${clase} pressable-row`}
        onClick={alTocar}
        disabled={props.deshabilitado}
      >
        {adentro}
      </button>
    )
  }
  return <div className={clase}>{adentro}</div>
}

type EnlaceProps = { a: To; clase: string; estado?: object | undefined; children: ReactNode }
function Enlace({ a, clase, estado, children }: EnlaceProps) {
  const { replace, ...fila } = useFila(typeof a === 'string' ? a : (a.pathname ?? ''))
  return (
    <Link
      to={a}
      state={{ ...desdeAca, ...estado }}
      replace={replace}
      className={`${clase} pressable-row`}
      {...fila}
    >
      {children}
    </Link>
  )
}

/** Algo que se puede tildar. Toda la fila lo cambia. */
export function RenglonTilde({
  tildado,
  alCambiar,
  falta,
  ...renglon
}: {
  tildado: boolean
  alCambiar: (tildado: boolean) => void
  /** Hay que tildarla para seguir: se marca en rojo. */
  falta?: boolean
} & Pick<RenglonProps, 'titulo' | 'sub' | 'tonoSub' | 'cuanto' | 'tono'>) {
  return (
    <label className={`${styles.renglon} pressable-row`}>
      <input
        type="checkbox"
        className={styles.tilde}
        checked={tildado}
        aria-invalid={falta || undefined}
        onChange={(evento) => alCambiar(evento.target.checked)}
      />
      <span className={styles.que}>
        <span className={styles.titulo}>{renglon.titulo}</span>
        {renglon.sub && (
          <span
            className={unir(
              styles.sub,
              falta ? styles.rojo : renglon.tonoSub && styles[renglon.tonoSub],
            )}
          >
            {renglon.sub}
          </span>
        )}
      </span>
      {renglon.cuanto !== undefined && (
        <span className={unir(styles.cuanto, renglon.tono && styles[renglon.tono])}>
          {renglon.cuanto}
        </span>
      )}
    </label>
  )
}

/** Renglones que casi nunca hacen falta: se abren tocando el título. */
export function Plegado({
  titulo,
  cuanto,
  children,
  abierto,
}: {
  titulo: ReactNode
  cuanto?: ReactNode
  children: ReactNode
  abierto?: boolean
}) {
  return (
    <details className={styles.plegado} open={abierto}>
      <summary className={unir(styles.renglon, styles.apagado, 'pressable-row')}>
        <span className={styles.que}>
          <span className={unir(styles.titulo, styles.conFlecha)}>
            {titulo}
            <IconChevronRight aria-hidden="true" size={16} className={styles.flecha} />
          </span>
        </span>
        {cuanto !== undefined && <span className={styles.cuanto}>{cuanto}</span>}
      </summary>
      <div>{children}</div>
    </details>
  )
}

/** Algo para hacer, arriba de todo. */
export function RenglonAviso({
  texto,
  a,
  urgente,
}: {
  texto: string
  a: To
  urgente?: boolean | undefined
}) {
  return (
    <Link
      to={a}
      state={desdeAca}
      className={`${styles.renglon} ${styles.aviso} pressable-row`}
      data-urgente={urgente || undefined}
    >
      <span className={styles.que}>
        <span className={styles.titulo}>{texto}</span>
      </span>
      <IconChevronRight aria-hidden="true" size={18} className={styles.flecha} />
    </Link>
  )
}

export const Vacio = ({ children }: { children: ReactNode }) => (
  <div className={styles.vacio} data-vacio>
    {children}
  </div>
)
