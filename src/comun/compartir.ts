import { avisar } from './avisos.ts'

export async function copiar(texto: string, copiado: string) {
  try {
    await navigator.clipboard.writeText(texto)
    avisar({ texto: copiado })
  } catch {
    avisar({ texto: 'No se pudo copiar.', esError: true })
  }
}
