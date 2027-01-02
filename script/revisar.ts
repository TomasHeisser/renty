import { hoyEs } from '../src/dominio/fechas.ts'
import { plural } from '../src/dominio/textos.ts'
import { type Boleta, CASA, type Config, type Contrato } from '../src/dominio/tipos.ts'
import { guardarPdf, textoDelPdf } from './archivos.ts'
import { contarEstado, guardar, type Leido, leerLista } from './base.ts'
import {
  bajarPdf,
  buscarMails,
  conEtiqueta,
  desetiquetar,
  ETIQUETA,
  enlaceAlMail,
  esPdf,
  etiquetaDeCargadas,
  etiquetar,
  leerMail,
  type Mail,
  pdfAdjunto,
} from './correo.ts'
import type { Blob } from './google.ts'
import {
  contar,
  esMismoMonto,
  type Incorporada,
  incorporar,
  leerPdf,
  type Origen,
  pedirPdf,
} from './incorporar.ts'
import {
  contarCuota,
  cuotasDelMailEpe,
  cuotasSinPdf,
  type Leida,
  leerInternet,
  nombreDelPdf,
  proveedorDelPdf,
} from './leer.ts'
import {
  type Clase,
  type Cuentas,
  clasificar,
  cuentasDe,
  type DeQuien,
  linkDeFactura,
  PROVEEDORES,
} from './mails.ts'

/** Las boletas y lo que hace falta para reconocerlas, al día con lo que se va guardando. */
export type Mesa = {
  config: Config
  contratos: Contrato[]
  boletas: Boleta[]
  cuentas: Cuentas
  poner: (boletas: Boleta[]) => void
}

export function abrirMesa(): Mesa {
  const simples = <T>(lista: Leido[]) => lista.map(({ id, dato }) => ({ ...dato, id }) as T)
  const config = simples<Config>(leerLista('config')).find((c) => c.id === 'general')
  if (!config) throw new Error('Renty todavía no tiene datos.')
  const leidas = leerLista('boletas')
  const guardados = new Map(leidas.map((b) => [b.id, b.guardado]))
  const mesa: Mesa = {
    config,
    contratos: simples<Contrato>(leerLista('contratos')),
    boletas: simples<Boleta>(leidas),
    cuentas: cuentasDe(config),
    poner(nuevas) {
      if (nuevas.length === 0) return
      const con = nuevas.map((b) => ({ ...b, v: (b.v ?? 0) + 1 }))
      const cuando = guardar(
        con.map((dato) => {
          const guardado = guardados.get(dato.id)
          return { en: 'boletas', id: dato.id, dato, ...(guardado && { si: { guardado } }) }
        }),
      )
      // Solo lo recién guardado: las demás pueden haber cambiado en la app desde que se leyeron.
      con.forEach(({ id }, i) => {
        guardados.set(id, cuando[i] ?? '')
      })
      const ids = new Set(con.map((b) => b.id))
      mesa.boletas = [...mesa.boletas.filter((b) => !ids.has(b.id)), ...con]
    },
  }
  return mesa
}

const delKiosco = (unidad: string) => unidad === 'Kiosco'

type Suma = { nuevas: number; pidenPdf: number; sinLeer: number; faltaron: boolean }

/** Lo que se sabe que no es una boleta de la casa, para no abrirlo cada hora. */
const IGNORADOS = 'mailsIgnorados'
const MAXIMO_IGNORADOS = 300

/** Revisa los mails nuevos. Lo que no entre en el tiempo queda para la próxima. */
export function revisarMail(aPedido: boolean, hasta = Date.now() + 4 * 60_000): string {
  const propiedades = PropertiesService.getScriptProperties()
  const mesa = abrirMesa()
  const etiqueta = etiquetaDeCargadas()
  const cargados = new Set(conEtiqueta(etiqueta))
  // A pedido se miran todos de nuevo: puede haber cambiado un número de cuenta.
  const ignorados: string[] = aPedido ? [] : JSON.parse(propiedades.getProperty(IGNORADOS) ?? '[]')
  const suma: Suma = { nuevas: 0, pidenPdf: 0, sinLeer: 0, faltaron: false }

  for (const quien of PROVEEDORES) {
    for (const id of buscarMails(quien.consulta)) {
      if (cargados.has(id) || ignorados.includes(id)) continue
      // Ya está a la vista, esperando su PDF, o se descartó sin poder leerla.
      const suyas = mesa.boletas.filter((b) => b.grupo === `mail:${id}`)
      if (suyas.some((b) => (b.faltaPdf && b.vto1) || (b.estado === 'descartada' && !b.vto1))) {
        continue
      }
      if (Date.now() > hasta) {
        suma.faltaron = true
        continue
      }
      try {
        const mail = leerMail(id)
        const clase = clasificar(quien.proveedor, mail, mesa.cuentas)
        const listo = clase.boleta && cargarMail(quien, mail, clase, mesa, suma)
        if (listo === 'cargado') etiquetar(id, etiqueta)
        else if (!clase.boleta || listo === 'aparte') ignorados.push(id)
      } catch (error) {
        // Uno que falla no frena a los demás. Se vuelve a probar en la próxima pasada.
        // biome-ignore lint/suspicious/noConsole: queda en el registro del script.
        console.error(`Un mail de ${quien.proveedor}: ${error}`)
        suma.sinLeer++
      }
    }
  }
  propiedades.setProperty(IGNORADOS, JSON.stringify(ignorados.slice(-MAXIMO_IGNORADOS)))
  const texto = contarRevision(suma, conEtiqueta(etiqueta).length)
  contarEstado('mail', { cuando: Date.now(), texto })
  return texto
}

/** Para que la próxima revisión mire todo de nuevo, como la primera vez. */
export function olvidarMails() {
  const etiqueta = etiquetaDeCargadas()
  for (const id of conEtiqueta(etiqueta)) desetiquetar(id, etiqueta)
  const propiedades = PropertiesService.getScriptProperties()
  propiedades.deleteProperty(IGNORADOS)
  propiedades.deleteProperty('ultimoMail')
}

export function contarRevision(s: Suma, cargados: number): string {
  const partes = [
    s.nuevas ? plural(s.nuevas, 'boleta nueva por revisar', 'boletas nuevas por revisar') : '',
    s.pidenPdf ? plural(s.pidenPdf, 'necesita el PDF', 'necesitan el PDF') : '',
    s.sinLeer ? plural(s.sinLeer, 'no se pudo leer', 'no se pudieron leer') : '',
  ].filter(Boolean)
  const texto = partes.join(', ') || 'no hay boletas nuevas'
  const borrar = cargados
    ? `. ${plural(cargados, 'mail ya cargado se puede', 'mails ya cargados se pueden')} borrar (etiqueta ${ETIQUETA})`
    : ''
  return `${texto}${s.faltaron ? '. Quedó algo sin mirar: sigue en un rato' : ''}${borrar}`
}

/**
 * `cargado`: ya se puede borrar el mail. `aparte`: no es de la casa, o hay otra con otro monto y conviene
 * conservarlo. `pendiente`: hay que volver a mirarlo.
 */
function cargarMail(
  quien: DeQuien,
  mail: Mail,
  clase: Extract<Clase, { boleta: true }>,
  mesa: Mesa,
  suma: Suma,
): 'cargado' | 'aparte' | 'pendiente' {
  const origen: Origen = {
    grupo: `mail:${mail.id}`,
    recibida: mail.fecha,
    link: enlaceAlMail(mail.id),
  }
  if (quien.proveedor === 'EPE') return cargarEpe(quien, mail, clase.cliente, origen, mesa, suma)
  let leida: Leida
  try {
    const r = leerDelMail(quien, mail, mesa)
    if (typeof r === 'string') return 'aparte'
    leida = r.leida
    const { fechaInicial } = mesa.config
    // Solo se guarda el PDF de lo que se carga: el de una vieja ya está en su carpeta.
    if (r.pdf && leida.cuotas.some((c) => c.vto1 >= fechaInicial)) {
      origen.link = archivar(r.pdf, leida, mesa).getUrl()
    }
  } catch (error) {
    // No se etiqueta: se vuelve a probar en la próxima pasada.
    const motivo = error instanceof Error ? error.message : String(error)
    if (!mesa.boletas.some((b) => b.grupo === origen.grupo)) {
      mesa.poner(
        pedirPdf(
          { ...quien, medidorDe: CASA },
          origen,
          `no se pudo leer sola: ${motivo}. Si tenés el PDF, subilo`,
        ),
      )
    }
    suma.sinLeer++
    return 'pendiente'
  }
  return poner(mesa, leida, origen, suma)
}

function poner(mesa: Mesa, leida: Leida, origen: Origen, suma: Suma): 'cargado' | 'aparte' {
  const hecho = incorporar(mesa, leida, origen)
  mesa.poner(hecho.guardar)
  suma.nuevas += hecho.nuevas
  return hecho.distintas ? 'aparte' : 'cargado'
}

const archivar = (pdf: Blob, leida: Leida, { boletas }: Mesa) =>
  guardarPdf(pdf, leida.medidorDe, nombreDelPdf(leida), (link) =>
    boletas.some(
      (b) => b.link === link && leida.cuotas.some((c) => esMismoMonto(b.monto1, c.monto1)),
    ),
  )

function leerDelMail(
  quien: DeQuien,
  mail: Mail,
  mesa: Mesa,
): { leida: Leida; pdf?: Blob } | string {
  const { proveedor, servicio } = quien
  if (servicio === 'Internet') {
    const { cuotas } = leerInternet(mail.texto)
    const base = { proveedor, servicio, medidorDe: CASA }
    // Personal no manda el PDF: queda el link al mail.
    if (proveedor === 'Personal') {
      return { leida: { ...base, cuotas: cuotas.map((c) => ({ ...c, sinPdf: true })) } }
    }
    return { leida: { ...base, cuotas }, pdf: pdfAdjunto(mail) }
  }
  let pdf: Blob
  if (proveedor === 'ASSA') {
    const link = linkDeFactura(proveedor, mail.html)
    if (!link) throw new Error('no encontré el link a la factura')
    pdf = bajarPdf(link)
  } else pdf = pdfAdjunto(mail)
  const leida = leerPdf(proveedor, textoDelPdf(pdf), mesa.cuentas)
  return typeof leida === 'string' ? leida : { leida, pdf }
}

/** EPE no deja bajar el PDF: se arma con el mail y, si no alcanza, queda a la vista pidiéndolo. */
function cargarEpe(
  quien: DeQuien,
  mail: Mail,
  cliente: string,
  origen: Origen,
  mesa: Mesa,
  suma: Suma,
): 'cargado' | 'aparte' | 'pendiente' {
  const medidorDe = mesa.cuentas.epe[cliente] ?? ''
  // La luz del kiosco la paga su inquilino.
  if (delKiosco(medidorDe)) return 'aparte'
  origen.link = linkDeFactura('EPE', mail.html).replace(/^http:/i, 'https:') || origen.link
  const { boletas, contratos, config } = mesa
  const suyas = boletas.filter(
    (b) => b.servicio === 'Luz' && b.medidorDe === medidorDe && b.estado !== 'descartada',
  )
  const delMail = cuotasDelMailEpe(mail.texto)
  const faltan = delMail.filter(
    (c) =>
      c.vto1 >= config.fechaInicial &&
      !suyas.some(
        (b) => b.vto1.slice(0, 7) === c.vto1.slice(0, 7) && Math.abs(b.monto1 - c.monto1) < 100,
      ),
  )
  if (delMail.length && faltan.length === 0) return 'cargado'

  const armadas = cuotasSinPdf({
    cuotas: delMail,
    desde: suyas.reduce((ultima, b) => (b.hasta > ultima ? b.hasta : ultima), ''),
    contratos: contratos.filter((c) => c.unidad === medidorDe),
    redondeo: config.redondeo,
  })
  if (typeof armadas === 'string') {
    if (mesa.boletas.some((b) => b.grupo === origen.grupo)) return 'pendiente'
    const dice = delMail.map(contarCuota).join('; ')
    mesa.poner(
      pedirPdf(
        { ...quien, medidorDe },
        origen,
        `${armadas}. Abrila en la EPE, bajá el PDF y subilo${dice ? `. El mail dice: ${dice}` : ''}`,
        faltan,
      ),
    )
    suma.pidenPdf++
    return 'pendiente'
  }
  const leida: Leida = { proveedor: 'EPE', servicio: 'Luz', medidorDe, cuotas: armadas }
  return poner(mesa, leida, origen, suma)
}

/** Un PDF que se subió desde la app. Devuelve qué se hizo, para mostrarlo. */
export function cargarPdf(pdf: Blob, mesa: Mesa): string {
  if (!esPdf(pdf)) return 'No es un PDF: no se guardó.'
  const texto = textoDelPdf(pdf)
  const proveedor = proveedorDelPdf(texto)
  if (!proveedor) {
    return 'No parece una boleta de luz, gas, agua o internet: no se guardó.'
  }
  const leida = leerPdf(proveedor, texto, mesa.cuentas)
  if (typeof leida === 'string') return `No se guardó: ${leida}.`
  const archivo = archivar(pdf, leida, mesa)
  if (delKiosco(leida.medidorDe)) {
    return `${contar(leida)}: se guardó el PDF. La paga el kiosco, así que no se carga.`
  }
  const antes = mesa.boletas
  const hecho = incorporar(mesa, leida, {
    grupo: `pdf:${archivo.getId()}`,
    recibida: hoyEs(),
    link: archivo.getUrl(),
  })
  mesa.poner(hecho.guardar)
  // El mail que la anunció ya se puede borrar.
  const mails = new Set(
    antes
      .filter((b) => hecho.guardar.some((g) => g.id === b.id) && b.grupo.startsWith('mail:'))
      .map((b) => b.grupo.slice('mail:'.length)),
  )
  for (const id of mails) {
    try {
      etiquetar(id, etiquetaDeCargadas())
    } catch {
      // El mail ya no está: no hay nada que etiquetar.
    }
  }
  return `${contar(leida)}: ${contarPdf(hecho)}`
}

export function contarPdf(h: Incorporada): string {
  if (h.nuevas) return 'quedó por revisar.'
  if (h.completadas) return 'ya estaba cargada, y ahora tiene su PDF.'
  if (h.distintas)
    return 'hay otra por revisar del mismo vencimiento, con otro monto. Compará las dos.'
  if (h.yaEstaban) return 'ya estaba cargada.'
  return 'es de antes de Renty y ya está pagada. Se guardó solo el PDF.'
}
