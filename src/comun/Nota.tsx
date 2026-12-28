import type { ReactNode } from 'react'
import styles from './Nota.module.css'

/** Algo para mirar, junto a lo que describe. `mal`: con esto no se puede seguir. */
export const Nota = ({ children, mal }: { children: ReactNode; mal?: boolean }) => (
  <p className={styles.nota} data-mal={mal || undefined}>
    {children}
  </p>
)
