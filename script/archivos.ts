import type { Archivo, Blob } from './google.ts'

/** El identificador de la carpeta de Drive de cada unidad. Se pone al publicar (ver `.env.example`). */
const CARPETAS: Record<string, string> = JSON.parse(import.meta.env.VITE_CARPETAS || '{}')
export const CARPETA_RESPALDOS: string = import.meta.env.VITE_CARPETA_RESPALDOS || ''

/** Lo guarda en la carpeta de su unidad. Si ya hay uno con ese nombre, usa ese: nunca duplica. */
export function guardarPdf(pdf: Blob, unidad: string, nombre: string): Archivo {
  const id = CARPETAS[unidad]
  if (!id) throw new Error(`no hay una carpeta para ${unidad}`)
  const carpeta = DriveApp.getFolderById(id)
  const ya = carpeta.getFilesByName(nombre)
  return ya.hasNext() ? ya.next() : carpeta.createFile(pdf.setName(nombre))
}

/**
 * Google sabe leer un PDF si se lo convierte en un documento: se crea uno, se pide su texto y se borra
 * enseguida (solo ese).
 */
export function textoDelPdf(pdf: Blob): string {
  const documento = Drive.Files.create(
    { name: '(temporal) lectura de boleta', mimeType: 'application/vnd.google-apps.document' },
    pdf,
    { ocrLanguage: 'es' },
  )
  try {
    const r = UrlFetchApp.fetch(
      `https://www.googleapis.com/drive/v3/files/${documento.id}/export?mimeType=text/plain`,
      {
        headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
        muteHttpExceptions: true,
      },
    )
    if (r.getResponseCode() !== 200) {
      throw new Error(`Google no pudo leer el PDF (código ${r.getResponseCode()})`)
    }
    return r.getContentText('UTF-8')
  } finally {
    Drive.Files.remove(documento.id)
  }
}
