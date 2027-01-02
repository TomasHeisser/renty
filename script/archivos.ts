import type { Archivo, Blob } from './google.ts'

/** El identificador de la carpeta de Drive de cada unidad. Se pone al publicar (ver `.env.example`). */
const CARPETAS: Record<string, string> = JSON.parse(import.meta.env.VITE_CARPETAS || '{}')
export const CARPETA_RESPALDOS: string = import.meta.env.VITE_CARPETA_RESPALDOS || ''

const iguales = (a: Blob, b: Blob) => {
  const [x, y] = [a.getBytes(), b.getBytes()]
  return x.length === y.length && x.every((byte, i) => byte === y[i])
}

/**
 * Lo guarda en la carpeta de su unidad. Si ya está, usa ese: nunca duplica. Con el mismo nombre y otro
 * contenido es otra boleta, como una corregida: se guarda aparte, con un número. `esDeEsta` reconoce la
 * que el proveedor volvió a armar: cambia el archivo, pero es la misma.
 */
export function guardarPdf(
  pdf: Blob,
  unidad: string,
  nombre: string,
  esDeEsta: (link: string) => boolean,
): Archivo {
  const id = CARPETAS[unidad]
  if (!id) throw new Error(`no hay una carpeta para ${unidad}`)
  const carpeta = DriveApp.getFolderById(id)
  for (let n = 1; ; n++) {
    const suyo = n === 1 ? nombre : nombre.replace(/\.pdf$/i, ` (${n}).pdf`)
    const ya = carpeta.getFilesByName(suyo)
    if (!ya.hasNext()) return carpeta.createFile(pdf.setName(suyo))
    while (ya.hasNext()) {
      const archivo = ya.next()
      if (esDeEsta(archivo.getUrl()) || iguales(archivo.getBlob(), pdf)) return archivo
    }
  }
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
