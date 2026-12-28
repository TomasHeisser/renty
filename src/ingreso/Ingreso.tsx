import { useState } from 'react'
import styles from './Ingreso.module.css'
import { entrarConGoogle, problemaDeIngreso, salir } from './sesion.ts'

export function Ingreso() {
  const [ocupado, setOcupado] = useState(false)
  const [problema, setProblema] = useState<string | null>(null)

  async function entrar() {
    setOcupado(true)
    setProblema(null)
    try {
      await entrarConGoogle()
    } catch (error) {
      setProblema(problemaDeIngreso(error))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <main className={styles.main}>
      <img src="/icono.svg" alt="" className={styles.icono} />
      <h1>Renty</h1>
      <button type="button" className={styles.boton} onClick={entrar} disabled={ocupado}>
        {ocupado ? 'Esperando a Google…' : 'Entrar con Google'}
      </button>
      <p role="alert" className={styles.problema}>
        {problema}
      </p>
    </main>
  )
}

export type Motivo = 'sinAcceso' | 'sinConexion' | 'vacio' | 'error'
const TEXTOS: Record<Motivo, { titulo: string; texto: string }> = {
  sinAcceso: {
    titulo: 'Esta cuenta no tiene acceso',
    texto: 'Renty es de una sola persona. Salí y entrá con la cuenta de siempre.',
  },
  sinConexion: {
    titulo: 'Falta conexión',
    texto:
      'La primera vez en este dispositivo hace falta internet para traer los datos. Cuando vuelva, sigue solo.',
  },
  vacio: {
    titulo: 'Todavía no hay datos',
    texto: 'Falta traerlos de la planilla. Cuando estén, aparecen solos.',
  },
  error: {
    titulo: 'No se pudieron leer los datos',
    texto: 'Puede ser un problema momentáneo. Probá de nuevo en un rato.',
  },
}

export function SinDatos({ motivo, email }: { motivo: Motivo; email: string }) {
  const { titulo, texto } = TEXTOS[motivo]
  return (
    <main className={styles.main}>
      <img src="/icono.svg" alt="" className={styles.icono} />
      <h1>{titulo}</h1>
      <p className={styles.nota}>{texto}</p>
      <p className={styles.email}>{email}</p>
      {motivo === 'error' && (
        <button type="button" className={styles.boton} onClick={() => location.reload()}>
          Reintentar
        </button>
      )}
      <button type="button" className={styles.segundo} onClick={salir}>
        Salir
      </button>
    </main>
  )
}
