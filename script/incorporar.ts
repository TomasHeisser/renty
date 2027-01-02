import { tienePdf } from '../src/dominio/boletas.ts'
import { ddmm, type Fecha, mesDe } from '../src/dominio/fechas.ts'
import { PESO, plata, redondearArriba } from '../src/dominio/plata.ts'
import { type Boleta, CASA, type Config, type Datos } from '../src/dominio/tipos.ts'
import {
  type Cuota,
  enUnaLinea,
  type Leida,
  leerAssa,
  leerEpe,
  leerGas,
  leerInternet,
  type Proveedor,
} from './leer.ts'
import type { Cuentas } from './mails.ts'

const DOMICILIO = import.meta.env.VITE_DOMICILIO || 'Calle Falsa 123'
const pegado = (t: string) => t.replace(/\s/g, '').toUpperCase()

/*
 * Qué hacer con una boleta leída: dejarla por revisar, completar la que esperaba su PDF, o nada si ya
 * estaba. Nunca toca los movimientos: eso pasa recién cuando se acepta en la app.
 */

/** Lee el PDF y controla que sea de la casa. Si no lo es, dice por qué. */
export function leerPdf(proveedor: Proveedor, texto: string, cuentas: Cuentas): Leida | string {
  if (proveedor === 'EPE') {
    const { cliente, cuotas } = leerEpe(texto)
    const medidorDe = cuentas.epe[cliente]
    if (!medidorDe) return `es de otro cliente de la EPE (${cliente || 'sin número'})`
    return { proveedor, servicio: 'Luz', medidorDe, cuotas }
  }
  if (proveedor === 'ASSA') {
    const { punto, cuotas } = leerAssa(texto)
    if (!punto || !cuentas.agua.includes(punto)) {
      return `es de otro punto de suministro (${punto || 'sin número'})`
    }
    return { proveedor, servicio: 'Agua', medidorDe: CASA, cuotas }
  }
  if (proveedor === 'Esperanza Servicios') {
    const { cliente, cuotas } = leerGas(texto)
    if (cliente !== cuentas.gas) return `es de otro cliente de gas (${cliente || 'sin número'})`
    return { proveedor, servicio: 'Gas', medidorDe: CASA, cuotas }
  }
  const junto = enUnaLinea(texto)
  if (proveedor === 'Personal' && !pegado(junto).includes(pegado(DOMICILIO))) {
    return 'es otra cuenta de Personal, no la de la casa'
  }
  if (
    proveedor === 'Wiltel' &&
    cuentas.internet &&
    !junto.split(/\D+/).includes(cuentas.internet)
  ) {
    return 'es otra cuenta de Wiltel, no la de la casa'
  }
  return { proveedor, servicio: 'Internet', medidorDe: CASA, cuotas: leerInternet(texto).cuotas }
}

export type Origen = {
  /** `mail:<id>` o `pdf:<id del archivo>`: lo que llega junto se revisa junto. */
  grupo: string
  recibida: Fecha
  /** El PDF en Drive o, si no está, dónde se puede abrir. */
  link: string
}

export type Incorporada = {
  guardar: Boleta[]
  nuevas: number
  /** Ya estaban, y ahora tienen su PDF. */
  completadas: number
  yaEstaban: number
  /** Hay otra por revisar del mismo vencimiento, con otro monto: se avisa en esa. */
  distintas: number
  /** Vencen antes de que empezara la cuenta: están pagas y en el historial. */
  viejas: number
}

const esMismoMedidor = (b: Boleta, l: Pick<Leida, 'servicio' | 'medidorDe'>) =>
  b.servicio === l.servicio && b.medidorDe === l.medidorDe
/** El mail de EPE trae el monto sin centavos: alcanza con que coincidan los pesos. */
export const esMismoMonto = (a: number, b: number) => a > 0 && Math.abs(a - b) < PESO
const LARGO_NOTAS = 1500
export const unirNotas = (...notas: string[]) =>
  notas.filter(Boolean).join('. ').slice(0, LARGO_NOTAS)

/** Con los centavos exactos, ¿se redondea igual? Lo ya cobrado o pagado no se mueve. */
function redondeaIgual(c: Cuota, b: Boleta, redondeo: number) {
  const r = (n: number) => redondearArriba(n, redondeo)
  return r(c.monto1) === r(b.monto1) && r(c.monto2 || c.monto1) === r(b.monto2 || b.monto1)
}

const SIN_PDF = /Salió del mail de la EPE[^.]*(\. )?|Sin PDF:[^.]*(\. )?|Período estimado(\. )?/g

/** A una cargada sin PDF le pone el link y, si no cambia ningún redondeo, los datos exactos. */
function completar(b: Boleta, c: Cuota, link: string, redondeo: number): Boleta {
  const { sinPdf: _, periodoEstimado, ...queda } = b
  const notas = b.notas.replace(SIN_PDF, '').trim()
  if (!redondeaIgual(c, b, redondeo)) {
    const aviso = `OJO: el PDF dice ${plata(c.monto1)} y cambia el redondeo. No se tocó ningún monto`
    return {
      ...queda,
      ...(periodoEstimado && { periodoEstimado }),
      link,
      notas: unirNotas(notas, aviso),
    }
  }
  return {
    ...queda,
    desde: c.desde,
    hasta: c.hasta,
    consumo: c.consumo,
    vto1: c.vto1,
    monto1: c.monto1,
    vto2: c.vto2,
    monto2: c.monto2,
    fijo: c.fijo || b.fijo,
    link,
    notas: unirNotas(notas, ...c.notas.filter((n) => !notas.includes(n))),
  }
}

export function incorporar(
  datos: Pick<Datos, 'boletas'> & { config: Pick<Config, 'fechaInicial' | 'redondeo'> },
  leida: Leida,
  origen: Origen,
): Incorporada {
  const { fechaInicial, redondeo } = datos.config
  const r: Incorporada = {
    guardar: [],
    nuevas: 0,
    completadas: 0,
    yaEstaban: 0,
    distintas: 0,
    viejas: 0,
  }
  // Un id ya usado es de otra boleta, aunque esté aceptada o descartada: nunca se vuelve a usar.
  const usados = new Set(datos.boletas.map((b) => b.id))
  const idNuevo = (n: number) => {
    const base = `${origen.grupo.replace(':', '-')}-${n}`
    let id = base
    for (let otro = 2; usados.has(id); otro++) id = `${base}-${otro}`
    usados.add(id)
    return id
  }
  const suyas = datos.boletas.filter((b) => esMismoMedidor(b, leida))
  const porRevisar = suyas.filter((b) => b.estado === 'porRevisar')
  // Las que no se habían podido leer no tienen ni vencimiento: la primera cuota ocupa su lugar. El de
  // otro mail, solo un PDF que se subió a mano para eso.
  const aMano = origen.grupo.startsWith('pdf:')
  const sinLeer = porRevisar.filter(
    (b) => !b.vto1 && (b.grupo === origen.grupo || (aMano && b.faltaPdf)),
  )

  for (const [i, c] of leida.cuotas.entries()) {
    if (c.vto1 < fechaInicial) {
      r.viejas++
      continue
    }
    const { notas, ...campos } = c
    const conPdf = !c.sinPdf
    const delMes = (b: Boleta) => b.vto1 !== '' && mesDe(b.vto1) === mesDe(c.vto1)
    const cargadas = suyas.filter((b) => b.estado === 'cargada' && delMes(b))
    const igual = cargadas.find((b) => esMismoMonto(b.monto1, c.monto1))
    if (igual) {
      if (conPdf && origen.link && !tienePdf(igual)) {
        r.guardar.push(completar(igual, c, origen.link, redondeo))
        r.completadas++
      } else r.yaEstaban++
      continue
    }
    // Descartada a propósito: ni ese mail ni otro igual la vuelven a traer. Soltar su PDF, sí.
    const yaDescartada = (b: Boleta) =>
      b.estado === 'descartada' &&
      delMes(b) &&
      (b.grupo === origen.grupo ||
        (origen.grupo.startsWith('mail') && esMismoMonto(b.monto1, c.monto1)))
    if (suyas.some(yaDescartada)) {
      r.yaEstaban++
      continue
    }
    const espera = porRevisar.find(
      (b) => delMes(b) && (esMismoMonto(b.monto1, c.monto1) || b.vto1 === c.vto1),
    )
    if (espera && (tienePdf(espera) || !conPdf)) {
      const nota = `OJO: llegó otra del mismo vencimiento por ${plata(c.monto1)}`
      if (!esMismoMonto(espera.monto1, c.monto1) && !espera.notas.includes(nota)) {
        r.guardar.push({ ...espera, notas: unirNotas(nota, espera.notas) })
      }
      if (esMismoMonto(espera.monto1, c.monto1)) r.yaEstaban++
      else r.distintas++
      continue
    }
    const lugar = espera ?? sinLeer.shift()
    const id = lugar?.id ?? idNuevo(i + 1)
    r.guardar.push({
      ...(lugar?.v !== undefined && { v: lugar.v }),
      ...campos,
      id,
      estado: 'porRevisar',
      servicio: leida.servicio,
      proveedor: leida.proveedor,
      medidorDe: leida.medidorDe,
      link: origen.link,
      // Si completa una que ya estaba, sigue junto a sus otras cuotas.
      grupo: lugar?.grupo || origen.grupo,
      recibida: lugar?.recibida ?? origen.recibida,
      notas: unirNotas(
        ...notas,
        cargadas.length ? 'OJO: ya hay otra cargada de ese mes, con otro monto' : '',
      ),
    })
    r.nuevas++
  }
  // Llegó el PDF y no había nada nuevo que cargar: la que lo esperaba ya no hace falta.
  if (r.nuevas === 0) {
    for (const b of sinLeer.filter((x) => x.grupo === origen.grupo)) {
      const nota = r.viejas ? 'Ya está pagada: es de antes de Renty' : 'Ya estaba cargada'
      r.guardar.push({ ...b, estado: 'descartada', notas: nota })
    }
  }
  return r
}

/** Una que no se puede cargar sin el PDF: queda a la vista, con el motivo. */
export function pedirPdf(
  leida: Pick<Leida, 'servicio' | 'medidorDe' | 'proveedor'>,
  origen: Origen,
  motivo: string,
  conocidas: { vto1: Fecha; monto1: number }[] = [],
): Boleta[] {
  const cuotas = conocidas.length ? conocidas : [{ vto1: '' as const, monto1: 0 }]
  return cuotas.map(({ vto1, monto1 }, i) => ({
    id: `${origen.grupo.replace(':', '-')}-${i + 1}`,
    estado: 'porRevisar',
    servicio: leida.servicio,
    proveedor: leida.proveedor,
    medidorDe: leida.medidorDe,
    cuota: cuotas.length > 1 ? `${i + 1} de ${cuotas.length}` : '',
    desde: '',
    hasta: '',
    consumo: null,
    vto1,
    monto1,
    vto2: '',
    monto2: 0,
    fijo: 0,
    link: origen.link,
    grupo: origen.grupo,
    recibida: origen.recibida,
    notas: unirNotas(motivo),
    faltaPdf: true,
  }))
}

/** `Luz casa, vence 09/12 y 08/01` */
export const contar = ({ servicio, medidorDe, cuotas }: Leida) =>
  `${servicio} ${medidorDe === CASA ? 'casa' : medidorDe.toLowerCase()}, vence ${cuotas.map((c) => ddmm(c.vto1)).join(' y ')}`
