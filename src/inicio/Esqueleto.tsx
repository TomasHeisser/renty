import styles from './Esqueleto.module.css'

/** La forma de Inicio mientras llegan los datos: así nada salta cuando aparecen. */
export function Esqueleto() {
  return (
    <main className={styles.main} aria-busy="true" aria-label="Leyendo los datos">
      <div className={styles.titulo} />
      <div className={styles.alta} />
      <div className={styles.baja} />
      <div className={styles.alta} />
    </main>
  )
}
