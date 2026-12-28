import { Link, useLocation } from 'react-router'
import { campos } from '../comun/campos.tsx'
import styles from './Tareas.module.css'

const TAREAS = [
  ['gasto', 'Gasto', '/cargar'],
  ['ingreso', 'Ingreso', '/cargar?tipo=ingreso'],
  ['cobrar', 'Cobrar', '/cobrar'],
  ['pagar', 'Pagar', '/pagar'],
] as const

/** Las cuatro formas de mover plata. Se pasa de una a otra sin volver al inicio. */
export function Tareas({ actual }: { actual: (typeof TAREAS)[number][0] }) {
  const { state } = useLocation()
  return (
    <nav aria-label="Qué anotar" className={campos.riel}>
      {TAREAS.map(([id, nombre, a]) => (
        <Link
          key={id}
          to={a}
          replace
          state={state}
          className={`${campos.opcion} ${styles.tarea} pressable-row`}
          aria-current={id === actual ? 'page' : undefined}
        >
          {nombre}
        </Link>
      ))}
    </nav>
  )
}
