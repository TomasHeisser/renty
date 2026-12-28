import { hoyEs } from '../src/dominio/fechas.ts'
import type { Blob, ParteDeMail } from './google.ts'
import { textoDeHtml } from './mails.ts'

// Gmail: solo lee los mails y les pone una etiqueta. Nunca borra ni manda.

export const ETIQUETA = 'Renty/Cargada'

export type Mail = {
  id: string
  fecha: string
  asunto: string
  html: string
  texto: string
  adjuntos: { nombre: string; id: string }[]
}

const bytes = (datos: string | number[]) =>
  typeof datos === 'string' ? Utilities.base64DecodeWebSafe(datos) : datos

function textoDeParte(parte: ParteDeMail): string {
  const datos = parte.body?.data
  if (!datos?.length) return ''
  const blob = Utilities.newBlob(bytes(datos))
  // Casi todo es UTF-8, aunque el mail diga otra cosa (pasa con EPE). Si no, lo que declara.
  const texto = blob.getDataAsString('UTF-8')
  if (!texto.includes('\uFFFD')) return texto
  const tipo = parte.headers?.find((h) => /^content-type$/i.test(h.name))?.value ?? ''
  return blob.getDataAsString(/charset="?([\w-]+)/i.exec(tipo)?.[1] ?? 'ISO-8859-1')
}

export function leerMail(id: string): Mail {
  const { internalDate, payload } = Gmail.Users.Messages.get('me', id, { format: 'full' })
  let html = ''
  let plano = ''
  const adjuntos: Mail['adjuntos'] = []
  const recorrer = (parte: ParteDeMail) => {
    if (parte.filename) {
      adjuntos.push({ nombre: parte.filename, id: parte.body?.attachmentId ?? '' })
    } else if (parte.mimeType === 'text/html') html += textoDeParte(parte)
    else if (parte.mimeType === 'text/plain') plano += textoDeParte(parte)
    for (const hija of parte.parts ?? []) recorrer(hija)
  }
  recorrer(payload)
  return {
    id,
    fecha: hoyEs(new Date(Number(internalDate))),
    asunto: payload.headers?.find((h) => h.name.toLowerCase() === 'subject')?.value ?? '',
    html,
    texto: html ? textoDeHtml(html) : plano.replace(/\s+/g, ' ').trim(),
    adjuntos,
  }
}

/** Del más viejo al más nuevo. No mira la papelera. */
export const buscarMails = (consulta: string) =>
  (
    Gmail.Users.Messages.list('me', { q: `${consulta} newer_than:60d`, maxResults: 25 }).messages ??
    []
  )
    .map((m) => m.id)
    .reverse()

export function etiquetaDeCargadas(): string {
  const ya = Gmail.Users.Labels.list('me').labels?.find((l) => l.name === ETIQUETA)
  return ya?.id ?? Gmail.Users.Labels.create({ name: ETIQUETA }, 'me').id
}

export const conEtiqueta = (etiqueta: string) =>
  (Gmail.Users.Messages.list('me', { labelIds: [etiqueta], maxResults: 200 }).messages ?? []).map(
    (m) => m.id,
  )

export const etiquetar = (id: string, etiqueta: string) =>
  Gmail.Users.Messages.modify({ addLabelIds: [etiqueta] }, 'me', id)

export const desetiquetar = (id: string, etiqueta: string) =>
  Gmail.Users.Messages.modify({ removeLabelIds: [etiqueta] }, 'me', id)

export const enlaceAlMail = (id: string) => `https://mail.google.com/mail/u/0/#all/${id}`

const PDF = [37, 80, 68, 70] // %PDF
export const esPdf = (blob: Blob) => {
  const inicio = blob.getBytes()
  return PDF.every((byte, i) => inicio[i] === byte)
}

export function pdfAdjunto(mail: Mail): Blob {
  const adjunto = mail.adjuntos.find((a) => /\.pdf$/i.test(a.nombre))
  if (!adjunto) throw new Error('el mail no trae el PDF adjunto')
  const { data } = Gmail.Users.Messages.Attachments.get('me', mail.id, adjunto.id)
  const blob = Utilities.newBlob(bytes(data), 'application/pdf', adjunto.nombre)
  if (!esPdf(blob)) throw new Error('el adjunto no es un PDF')
  return blob
}

/** Baja el PDF de un link. Prueba primero con https, aunque el mail traiga http. */
export function bajarPdf(url: string): Blob {
  let motivo = ''
  for (const intento of new Set([url.replace(/^http:/i, 'https:'), url])) {
    try {
      const r = UrlFetchApp.fetch(intento, { muteHttpExceptions: true })
      if (r.getResponseCode() === 200 && esPdf(r.getBlob())) return r.getBlob()
      motivo = `código ${r.getResponseCode()}`
    } catch {
      // El mensaje de Google puede traer el link entero, con su clave: no se copia.
      motivo = 'no se pudo conectar'
    }
  }
  throw new Error(`el link de la factura no devolvió un PDF (${motivo})`)
}
