import { Component, type ReactNode } from 'react'
import styles from '../ingreso/Ingreso.module.css'

/** Si una pantalla se rompe, en lugar de quedar todo en blanco ofrece volver a abrir la app. */
export class SiFalla extends Component<{ children: ReactNode }, { fallo: boolean }> {
  override state = { fallo: false }
  static getDerivedStateFromError = () => ({ fallo: true })

  override render() {
    if (!this.state.fallo) return this.props.children
    return (
      <main className={styles.main}>
        <img src="/icono.svg" alt="" className={styles.icono} />
        <h1>Algo falló</h1>
        <p className={styles.nota}>No se pudo mostrar esta pantalla. Lo guardado no cambió.</p>
        {/* Un enlace común: vuelve a cargar todo, no solo la pantalla. */}
        <a href="/" className={styles.boton}>
          Volver al inicio
        </a>
      </main>
    )
  }
}
