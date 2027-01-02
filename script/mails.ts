import type { Config, Servicio } from '../src/dominio/tipos.ts'
import type { Proveedor } from './leer.ts'

/*
 * Qué mails son una boleta de la casa. Internet pasa de Personal a Wiltel en enero de 2027: se miran
 * los dos, por si llega una última factura de Personal.
 */

export type DeQuien = { proveedor: Proveedor; servicio: Servicio; consulta: string }

export const PROVEEDORES: DeQuien[] = [
  {
    proveedor: 'Esperanza Servicios',
    servicio: 'Gas',
    consulta: 'from:noreply@informaticarroba.ar',
  },
  { proveedor: 'EPE', servicio: 'Luz', consulta: 'from:oficinavirtual@epe.santafe.gov.ar' },
  {
    proveedor: 'ASSA',
    servicio: 'Agua',
    consulta: 'from:facturadigital@aguassantafesinas.com',
  },
  { proveedor: 'Wiltel', servicio: 'Internet', consulta: 'from:wiltel.com.ar' },
  {
    proveedor: 'Personal',
    servicio: 'Internet',
    consulta: 'from:facturacion@email.personal.com.ar',
  },
]

/** Los números con los que se reconoce lo que es de la casa. */
export type Cuentas = { epe: Record<string, string>; gas: string; agua: string; internet: string }

const numeros = (texto: string) => texto.replace(/\D/g, '')
const primerNumero = (texto: string) => /\d{4,}/.exec(texto)?.[0] ?? ''

export function cuentasDe(config: Pick<Config, 'unidades' | 'cuentas'>): Cuentas {
  const epe: Cuentas['epe'] = {}
  for (const { nombre, epe: cliente } of config.unidades) {
    if (numeros(cliente)) epe[numeros(cliente)] = nombre
  }
  return {
    epe,
    gas: primerNumero(config.cuentas.gas),
    // Trae dos números: el del punto de suministro es el que se compara.
    agua: config.cuentas.agua,
    internet: primerNumero(config.cuentas.internet),
  }
}

/** Es de la casa, o por qué no. En EPE, además, de qué cliente. */
export type Clase = { boleta: true; cliente: string } | { boleta: false; motivo: string }

export function clasificar(
  proveedor: Proveedor,
  { asunto, texto }: { asunto: string; texto: string },
  cuentas: Cuentas,
): Clase {
  const no = (motivo: string): Clase => ({ boleta: false, motivo })
  const si: Clase = { boleta: true, cliente: '' }

  if (proveedor === 'EPE') {
    const escrito =
      /CLIENTE:?\s*([\d.]+)/i.exec(asunto)?.[1] ?? /suministro:?\s*([\d.]+)/i.exec(texto)?.[1]
    const cliente = numeros(escrito ?? '')
    if (!cliente) return no('no dice el número de cliente')
    if (!cuentas.epe[cliente]) return no(`el cliente ${cliente} no es de la casa`)
    return { boleta: true, cliente }
  }
  if (proveedor === 'ASSA') {
    if (/plan de (facilidades|pago)/i.test(asunto)) {
      return no('plan de pagos de la casa anterior')
    }
    return /factura digital/i.test(asunto) ? si : no('no es una factura')
  }
  if (proveedor === 'Personal') {
    if (!/el saldo total es/i.test(asunto)) return no('recordatorio o aviso, no es la factura')
    const servicios = /tus? servicios?:\s*([^$]{0,60})/i.exec(texto)?.[1] ?? ''
    return /fibra/i.test(servicios) ? si : no('no es la Fibra de la casa')
  }
  if (proveedor === 'Wiltel') {
    if (/c[oó]digo|contraseña|verificaci[oó]n/i.test(asunto)) return no('código de acceso')
    if (!/^\s*factura wiltel/i.test(asunto)) return no('no es una factura')
    // A esta casilla llegan también facturas de otra cuenta.
    const cuenta = /Cuenta\s*N\S*\s*(\d{6,})/i.exec(texto)?.[1]
    if (!cuenta) return no('no dice el número de cuenta')
    return cuenta === cuentas.internet ? si : no(`es de otra cuenta (${cuenta})`)
  }
  return si
}

const CON_TILDE: Record<string, string> = {
  a: 'á',
  e: 'é',
  i: 'í',
  o: 'ó',
  u: 'ú',
  A: 'Á',
  E: 'É',
  I: 'Í',
  O: 'Ó',
  U: 'Ú',
}

/** La letra de un código. Si no es de ninguna, un espacio. */
const letra = (codigo: number) =>
  codigo > 0x10ffff || (codigo >= 0xd800 && codigo <= 0xdfff) ? ' ' : String.fromCodePoint(codigo)

/** El texto de un HTML, en una sola línea. */
export const textoDeHtml = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;|&zwnj;|&#8203;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n: string) => letra(Number(n)))
    .replace(/&([aeiou])acute;/gi, (_, v: string) => CON_TILDE[v] ?? v)
    .replace(/&ntilde;/g, 'ñ')
    .replace(/&Ntilde;/g, 'Ñ')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

const SITIOS: Partial<Record<Proveedor, string>> = {
  EPE: 'www.epe.santafe.gov.ar',
  ASSA: 'assa.facturadospuntocero.com',
}

/** El link a la factura, solo si va al sitio del proveedor. */
export function linkDeFactura(proveedor: Proveedor, html: string): string {
  const enlaces = /<a\b[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi
  for (const m of html.matchAll(enlaces)) {
    const url = (m[1] ?? m[2] ?? '').replace(/&amp;/g, '&').trim()
    // Todo lo que hay hasta la primera barra: un usuario o un puerto pueden esconder otro sitio.
    const sitio = url.includes('\\') ? '' : /^https?:\/\/([^/?#]+)/i.exec(url)?.[1]?.toLowerCase()
    if (sitio && sitio === SITIOS[proveedor] && /ver factura/i.test(textoDeHtml(m[3] ?? ''))) {
      return url
    }
  }
  return ''
}
