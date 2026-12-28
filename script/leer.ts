import {
  diaNum,
  type Fecha,
  fechaLarga,
  mesDe,
  NOMBRES_MES,
  problemaDeFecha,
  sumarDias,
  ultimoDia,
} from '../src/dominio/fechas.ts'
import { PESO, pesos, plata, redondearArriba } from '../src/dominio/plata.ts'
import { CASA, type Contrato, type Servicio } from '../src/dominio/tipos.ts'

/*
 * Entra el texto de un PDF o de un mail y sale una boleta por cuota. Si falta un dato importante tira
 * un error: nunca inventa. Son las mismas reglas con las que se leyeron las boletas de 2026.
 */

export type Proveedor = 'EPE' | 'ASSA' | 'Esperanza Servicios' | 'Wiltel' | 'Personal'

/** Los montos, en centavos. */
export type Cuota = {
  cuota: string
  desde: Fecha
  hasta: Fecha
  consumo: number | null
  vto1: Fecha
  monto1: number
  vto2: Fecha | ''
  monto2: number
  fijo: number
  notas: string[]
  sinPdf?: boolean
  periodoEstimado?: boolean
}

export type Leida = { servicio: Servicio; medidorDe: string; proveedor: Proveedor; cuotas: Cuota[] }

const dos = (n: number) => String(n).padStart(2, '0')

/** En una sola línea, para que las búsquedas no dependan de los saltos de renglón. */
export const enUnaLinea = (texto: string) => texto.replace(/\\/g, '').replace(/\s+/g, ' ').trim()

/** `1.234,56` y `1234.56` (Wiltel usa punto) → 1234.56 */
function leerNumero(texto = ''): number {
  const t = texto.replace(/[^\d.,]/g, '')
  if (/,\d{1,6}$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'))
  if (/\.\d{1,2}$/.test(t)) return Number(t.replace(/,/g, ''))
  return Number(t.replace(/[.,]/g, ''))
}
const leerMonto = (texto?: string) => pesos(leerNumero(texto))

/** `09/12/2026` o `09-12-2026`. Vacía si no existe. */
export function leerFecha(texto = ''): Fecha | '' {
  const m = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(texto.trim())
  const fecha = m ? `${m[3]}-${m[2]}-${m[1]}` : ''
  return problemaDeFecha(fecha) ? '' : fecha
}
/** `091226`, como viene en los códigos de barras. */
const leerFechaCorta = (t = '') => leerFecha(`${t.slice(0, 2)}/${t.slice(2, 4)}/20${t.slice(4, 6)}`)

function fechaSegura(texto: string | undefined, que: string): Fecha {
  const fecha = leerFecha(texto)
  if (!fecha) throw new Error(`no encontré ${que}`)
  return fecha
}

type Vencimiento = {
  nro: number
  vto1: Fecha
  monto1: number
  vto2: Fecha | ''
  monto2: number
}

/** Une el código de barras con lo que dice el texto, y avisa si no coinciden. */
function unirCuotas(
  barras: Vencimiento[],
  texto: Vencimiento[],
  base: Pick<Cuota, 'desde' | 'hasta' | 'consumo' | 'notas'>,
): Cuota[] {
  const lista = barras.length ? barras : texto
  if (lista.length === 0) throw new Error('no encontré los vencimientos')
  return lista.map((c, i) => {
    const t = texto.find((x) => x.nro === c.nro)
    const notas = [...base.notas]
    if (barras.length && t && (t.vto1 !== c.vto1 || Math.abs(t.monto1 - c.monto1) > 1)) {
      notas.push('OJO: el código de barras y el texto de la boleta no coinciden, revisá el PDF')
    }
    // El recargo impreso puede diferir un centavo del código de barras: vale el impreso.
    const impreso = t && t.vto2 === c.vto2 && Math.abs(t.monto2 - c.monto2) < 5
    return {
      ...base,
      cuota: lista.length > 1 ? `${i + 1} de ${lista.length}` : '',
      vto1: c.vto1,
      monto1: c.monto1,
      vto2: c.vto2,
      monto2: impreso ? t.monto2 : c.monto2,
      fijo: 0,
      notas,
    }
  })
}

/** De quién es un PDF, por lo que dice adentro. */
export function proveedorDelPdf(texto: string): Proveedor | null {
  const t = enUnaLinea(texto)
  if (/Empresa Provincial de la Energ/i.test(t)) return 'EPE'
  if (/Esperanza Servicios SAPEM/i.test(t)) return 'Esperanza Servicios'
  if (/Punto Suministro:?\s*\d/i.test(t) || /VOL\.?\s*FACTURADO/i.test(t)) return 'ASSA'
  // Google lee solo la primera hoja, y ahí "Personal" es un dibujo: alcanza con Telecom.
  if (/TELECOM ARGENTINA/i.test(t)) return 'Personal'
  if (/wiltel/i.test(t)) return 'Wiltel'
  return null
}

// EPE: la luz ------------------------------------------------------------------------------------

export function leerEpe(textoPdf: string) {
  const t = enUnaLinea(textoPdf)
  const cliente = /Cliente:?\s*0*(\d{5,8})\b/i.exec(t)?.[1] ?? ''
  const periodo = /Desde:?\s*(\d{2}\/\d{2}\/\d{4})\s*Hasta:?\s*(\d{2}\/\d{2}\/\d{4})/i.exec(t)
  if (!periodo) throw new Error('no encontré el período de consumo')
  const kwh = /Consumo Total:?\s*([\d.]+)\s*kWh/i.exec(t)?.[1]
  const notas = kwh ? [`${kwh} kWh`] : []
  if (/DEUDA\s+VENCIDA\s+IMPAGA/i.test(t)) {
    notas.push('EPE avisa en la boleta que hay deuda vencida impaga')
  }

  // … 978 1 07 <número interno> <cuota> <ddmmaa> <centavos> <días> <recargo> …
  const barras = new Map<number, Vencimiento>()
  const enBarras = /978\s*1\s*07\s*\d{9}\s*0([1-9])\s*(\d{6})\s*(\d{12})\s*(\d{2})\s*(\d{7})/g
  for (const m of t.matchAll(enBarras)) {
    const vto1 = leerFechaCorta(m[2])
    const nro = Number(m[1])
    if (!vto1 || barras.has(nro)) continue
    const dias = Number(m[4])
    const monto1 = Number(m[3])
    barras.set(nro, {
      nro,
      vto1,
      monto1,
      vto2: dias ? sumarDias(vto1, dias) : '',
      monto2: dias ? monto1 + Number(m[5]) : 0,
    })
  }

  const texto: Vencimiento[] = []
  for (const nro of [1, 2]) {
    const a = new RegExp(
      `Importe Total Cuota ${nro}\\s*(\\d{2}/\\d{2}/\\d{4})[\\s$*]*([\\d.]+,\\d{2})`,
      'i',
    ).exec(t)
    if (!a) continue
    const b = new RegExp(
      `Recargo Cuota ${nro}\\s*Fecha:?\\s*(\\d{2}/\\d{2}/\\d{4})\\s*Importe Total:?[\\s$*]*([\\d.]+,\\d{2})`,
      'i',
    ).exec(t)
    texto.push({
      nro,
      vto1: fechaSegura(a[1], 'el vencimiento'),
      monto1: leerMonto(a[2]),
      vto2: b ? leerFecha(b[1]) : '',
      monto2: b ? leerMonto(b[2]) : 0,
    })
  }
  const cuotas = unirCuotas(
    [...barras.values()].sort((a, b) => a.nro - b.nro),
    texto,
    {
      desde: fechaSegura(periodo[1], 'el período de consumo'),
      hasta: fechaSegura(periodo[2], 'el período de consumo'),
      consumo: kwh ? Number(kwh.replace(/\./g, '')) : null,
      notas,
    },
  )
  return { cliente, cuotas }
}

export type CuotaDelMail = { vto1: Fecha; monto1: number }

/** Lo que anuncia el mail de EPE: el vencimiento y el monto, sin los centavos. */
export function cuotasDelMailEpe(textoMail: string): CuotaDelMail[] {
  const cuotas: CuotaDelMail[] = []
  for (const m of enUnaLinea(textoMail).matchAll(/(\d{2}-\d{2}-\d{4})\s*\$\s*([\d.]+,\d{2})/g)) {
    const vto1 = leerFecha(m[1])
    if (vto1) cuotas.push({ vto1, monto1: leerMonto(m[2]) })
  }
  return cuotas
}

/** El recargo al 2do vencimiento: 0,5082% en las 8 boletas de 2026 que se compararon. */
const RECARGO_EPE = 0.005082

/**
 * Las cuotas de EPE armadas solo con el mail, porque su sitio no deja que un programa baje el PDF. Como
 * todo se redondea a $1.000, da lo mismo que con el PDF. Cuando los centavos podrían cambiar la plata,
 * o falta un dato, devuelve por qué hace falta.
 */
export function cuotasSinPdf(pedido: {
  cuotas: CuotaDelMail[]
  /** La última lectura conocida de ese medidor. */
  desde: Fecha | ''
  contratos: Pick<Contrato, 'entrada' | 'salida'>[]
  redondeo: number
}): Cuota[] | string {
  const { cuotas, desde, contratos, redondeo } = pedido
  const primera = cuotas[0]
  if (!primera || cuotas.some((c) => !(c.monto1 > 0))) return 'el mail no trae los montos'
  if (!desde) return 'no hay una boleta anterior de ese medidor'
  // De la lectura anterior al vencimiento pasan unos 105 días. Si no, falta una boleta en el medio.
  const dias = diaNum(primera.vto1) - diaNum(desde)
  if (dias < 85 || dias > 130) return 'no coincide con la boleta anterior'
  const inicio = diaNum(desde)
  const cambio = contratos.some((c) =>
    [c.entrada, c.salida].some((f) => f && diaNum(f) >= inicio - 10 && diaNum(f) <= inicio + 80),
  )
  if (cambio) return 'hubo un cambio de inquilino en ese período'
  // Los centavos que faltan no tienen que cambiar el redondeo de ninguno de los dos montos.
  const r = (centavos: number) => redondearArriba(centavos, redondeo)
  const con = (centavos: number) => centavos * (1 + RECARGO_EPE)
  const enElLimite = cuotas.some(
    ({ monto1 }) =>
      r(monto1) !== r(monto1 + PESO) || r(con(monto1) - PESO) !== r(con(monto1 + PESO) + PESO),
  )
  if (enElLimite) return 'el monto está justo en el límite del redondeo'
  return cuotas.map(({ vto1, monto1 }, i) => ({
    cuota: cuotas.length > 1 ? `${i + 1} de ${cuotas.length}` : '',
    desde,
    hasta: sumarDias(desde, 60),
    consumo: null,
    vto1,
    monto1,
    vto2: '',
    monto2: Math.round(con(monto1) / PESO) * PESO,
    fijo: 0,
    notas: ['Salió del mail de la EPE, sin centavos y con el 2do vencimiento calculado'],
    sinPdf: true,
    periodoEstimado: true,
  }))
}

// ASSA: el agua ----------------------------------------------------------------------------------

export function leerAssa(textoPdf: string) {
  const t = enUnaLinea(textoPdf)
  const punto = /(?:P\.\s*S\.|Punto Suministro):?\s*(\d{6,10})/i.exec(t)?.[1] ?? ''
  const bimestre = /\b(20\d{2})\/0([1-6])\b/.exec(t)
  if (!bimestre) throw new Error('no encontré el bimestre')
  const nro = Number(bimestre[2])
  const mes = (n: number) => `${bimestre[1]}-${dos(n)}`
  const nombre = (n: number) => (NOMBRES_MES[n - 1] ?? '').slice(0, 3)
  const m3 = /VOL\.?\s*FACTURADO\s*([\d.]+,\d{2})\s*m3/i.exec(t)?.[1]
  const notas = [
    `Bimestre 0${nro} (${nombre(nro * 2 - 1)}-${nombre(nro * 2)})${/NO MEDIDO/i.test(t) ? '. No medido' : ''}`,
  ]
  const deuda = /Importe Deuda\s*([\d.]+,\d{2})/i.exec(t)?.[1]
  if (deuda && leerMonto(deuda) > 0) notas.push(`ASSA informa deuda vencida de $${deuda}`)

  // 53-040-01-… -<ddmmaa>-<centavos>-<días>-<recargo>-…
  const barras = new Map<Fecha, Vencimiento>()
  for (const m of t.matchAll(/-(\d{6})-(\d{14})-(\d{2})-(\d{10})-/g)) {
    const vto1 = leerFechaCorta(m[1])
    if (!vto1 || barras.has(vto1)) continue
    const dias = Number(m[3])
    const monto1 = Number(m[2])
    barras.set(vto1, {
      nro: 0,
      vto1,
      monto1,
      vto2: dias ? sumarDias(vto1, dias) : '',
      monto2: dias ? monto1 + Number(m[4]) : 0,
    })
  }
  const texto = new Map<Fecha, Vencimiento>()
  const enTexto =
    /(\d{2}\/\d{2}\/\d{4})[\s$*]*([\d.]+,\d{2})\s*PAGO AL\s*(\d{2}\/\d{2}\/\d{4})[\s$*]*([\d.]+,\d{2})/gi
  for (const m of t.matchAll(enTexto)) {
    const vto1 = leerFecha(m[1])
    if (!vto1 || texto.has(vto1)) continue
    texto.set(vto1, {
      nro: 0,
      vto1,
      monto1: leerMonto(m[2]),
      vto2: leerFecha(m[3]),
      monto2: leerMonto(m[4]),
    })
  }
  const numeradas = (mapa: Map<Fecha, Vencimiento>) =>
    [...mapa.values()]
      .sort((a, b) => a.vto1.localeCompare(b.vto1))
      .map((c, i) => ({ ...c, nro: i + 1 }))
  const cuotas = unirCuotas(numeradas(barras), numeradas(texto), {
    desde: `${mes(nro * 2 - 1)}-01`,
    hasta: ultimoDia(mes(nro * 2)),
    consumo: m3 ? leerNumero(m3) : null,
    notas,
  })
  return { punto, cuotas }
}

// Esperanza Servicios: el gas --------------------------------------------------------------------

type ClaveGas = 'fijo' | 'm3' | 'ibFijo' | 'ley' | 'interes' | 'iva' | 'tasa' | 'fondo' | 'otro'
type RenglonesGas = Record<ClaveGas, number>

const CLAVES_GAS: [ClaveGas, RegExp][] = [
  ['fijo', /^Cargo Fijo/i],
  ['m3', /^Cargo por M3/i],
  ['ibFijo', /^I\.B\.\s*Distrib\s*\(C/i],
  ['ley', /^Ley 25413/i],
  ['interes', /^Inter[eé]s/i],
  ['iva', /^IVA/i],
  ['tasa', /^Tasa Uso/i],
  ['fondo', /^Fdo/i],
]

const redondo = (n: number) => Math.round(n * 100) / 100
const total = (lista: number[]) => lista.reduce((s, x) => s + x, 0)

/**
 * Los renglones de la boleta con su monto, en pesos. En el PDF los nombres vienen juntos y los montos en
 * otro lado, en el mismo orden, salvo uno que a veces queda suelto. Se prueban las ubicaciones posibles
 * y solo se acepta la que cumple las cuentas de la boleta: todo suma el total, el IVA es el 21% de lo
 * que tiene arriba y la tasa municipal es cerca del 5%. Si no hay una sola posible, `null`.
 */
function renglonesGas(t: string, aPagar: number): RenglonesGas | null {
  const inicio = t.search(/Cargo Fijo\s+(?:[\d.,]+\s+)?Cargo por M3/i)
  if (inicio < 0) return null
  const fin = t.slice(inicio).search(/Ley 25565/i)
  const tramo = t.slice(inicio, fin < 0 ? inicio + 900 : inicio + fin)
  // "Interes por Mora-FB-…" es un renglón; "Tasa de interés por mora a la fecha…", una frase del pie.
  const nombres =
    tramo.match(
      /Cargo Fijo|Cargo por M3|I\.B\.\s*Transporte|I\.B\.\s*Distrib\s*\([^)]*\)|Impuesto IIBB[^.]*?Transporte|Ley 25413\s*-\s*\S+|Inter[eé]s por Mora-\S+|IVA 21%(?: Valor Gas)?|Tasa Uso Espacio P\S*blico|Fdo\.?\s*Fiduciario/gi,
    ) ?? []
  const precio = /Consumo:?\s*([\d.]+,\d+)\s*x\s*([\d.]+,\d+)/i.exec(tramo)
  if (nombres.length < 6 || !precio) return null
  const claves = nombres.map((n) => CLAVES_GAS.find(([, forma]) => forma.test(n))?.[0] ?? 'otro')

  const montos = (t.match(/\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)/g) ?? []).map(leerNumero)
  const cargoM3 = leerNumero(precio[1]) * leerNumero(precio[2])
  const donde = montos.findIndex((x) => Math.abs(x - cargoM3) < 0.5)
  const m3 = montos[donde]
  const tarifa = redondo(leerNumero(/\d{1,3}(?:\.\d{3})+,\d{6}/.exec(t)?.[0]))
  if (m3 === undefined || !(tarifa > 0)) return null

  const resto = claves.length - 2
  const probar = (lista: (number | undefined)[]): RenglonesGas | null => {
    const llenos = lista.filter((x) => x !== undefined)
    if (llenos.length !== resto) return null
    const todos = [tarifa, m3, ...llenos]
    if (Math.abs(total(todos) - aPagar) > 0.03) return null
    const r: RenglonesGas = {
      fijo: 0,
      m3: 0,
      ibFijo: 0,
      ley: 0,
      interes: 0,
      iva: 0,
      tasa: 0,
      fondo: 0,
      otro: 0,
    }
    let base = 0
    let iva: number | null = null
    let ivaDelInteres = 0
    let antesDeLaTasa = 0
    claves.forEach((clave, i) => {
      const monto = todos[i] ?? 0
      r[clave] += monto
      if (clave === 'tasa') antesDeLaTasa = total(todos.slice(0, i))
      if (clave === 'iva') {
        if (iva === null) iva = monto
        else ivaDelInteres += monto
      }
      if (iva === null && clave !== 'interes') base += monto
    })
    if (iva === null || Math.abs(base * 0.21 - iva) > 0.05) return null
    if (Math.abs(r.interes * 0.21 - ivaDelInteres) > 0.05) return null
    if (!(r.tasa > antesDeLaTasa * 0.03 && r.tasa < antesDeLaTasa * 0.07)) return null
    return r.ibFijo > 0 && r.ibFijo < tarifa * 0.1 ? r : null
  }

  const seguidos = montos.slice(donde + 1)
  const directo = probar(seguidos.slice(0, resto))
  if (directo) return directo
  // Con un monto suelto: primero los dos lugares conocidos; si no, cualquiera, si todos dan lo mismo.
  const conSuelto = (lugar: number) =>
    montos.flatMap((x, k) => {
      if (k >= donde && k < donde + resto) return []
      const lista = seguidos.slice(0, resto - 1)
      lista.splice(lugar, 0, x)
      return probar(lista) ?? []
    })
  const iguales = (lista: RenglonesGas[]) => {
    const primera = lista[0]
    if (!primera) return null
    const fijo = fijoConImpuestos(primera)
    return lista.every((r) => Math.abs(fijoConImpuestos(r) - fijo) < 0.5) ? primera : null
  }
  return (
    iguales(conSuelto(resto - 1)) ??
    iguales(conSuelto(5)) ??
    iguales(Array.from({ length: resto }, (_, i) => conSuelto(i)).flat())
  )
}

/**
 * El cargo fijo con sus impuestos: Cargo Fijo + su Ingresos Brutos + 21% de IVA + la parte que le toca
 * de la tasa municipal y de la Ley 25413.
 */
const fijoConImpuestos = (r: RenglonesGas) =>
  redondo(r.fijo + r.ibFijo + r.fijo * 0.21 + ((r.tasa + r.ley) * r.fijo) / (r.fijo + r.m3))

export function leerGas(textoPdf: string) {
  const t = enUnaLinea(textoPdf)
  const cliente = /NUMERO CLIENTE\s*0*(\d{3,8})/i.exec(t)?.[1] ?? ''
  const aPagar = /TOTAL A PAGAR\s*\$\s*([\d.]+,\d{2})/i.exec(t)?.[1]
  const vto = /(?<!PR[OÓ]XIMO )VENCIMIENTO\s*(\d{2}\/\d{2}\/\d{4})/i.exec(t)?.[1]
  const liquidacion = /LIQUIDACI[OÓ]N\s*(\d)\s*de\s*(\d)/i.exec(t)
  const lecturas =
    /(\d{2}\/\d{2}\/\d{4})\s+[\d.]+,\d{2}\s+[A-Z]\s+(\d{2}\/\d{2}\/\d{4})\s+[\d.]+,\d{2}\s+[A-Z]\b/.exec(
      t,
    )
  if (!aPagar) throw new Error('no encontré el total')
  if (!vto) throw new Error('no encontré el vencimiento')
  if (!lecturas) throw new Error('no encontré las fechas de lectura')
  const m3 = /CONSUMO TOTAL\s*([\d.]+,\d{2})/i.exec(t)?.[1]
  const notas = m3 ? [`${m3} m³`] : []
  const r = renglonesGas(t, leerNumero(aPagar))
  if (!r) notas.push('OJO: no pude separar el cargo fijo del consumo, cargalo con Corregir')
  else if (r.interes > 0) notas.push(`Incluye interés por mora de ${plata(pesos(r.interes))}`)
  if (/DETALLE DE DEUDA PENDIENTE/i.test(t) && !/No registra deuda pendiente/i.test(t)) {
    notas.push('La boleta informa deuda pendiente')
  }
  const cuota: Cuota = {
    cuota: liquidacion ? `${liquidacion[1]} de ${liquidacion[2]}` : '',
    desde: fechaSegura(lecturas[1], 'las fechas de lectura'),
    hasta: fechaSegura(lecturas[2], 'las fechas de lectura'),
    consumo: m3 ? leerNumero(m3) : null,
    vto1: fechaSegura(vto, 'el vencimiento'),
    monto1: leerMonto(aPagar),
    vto2: '',
    monto2: 0,
    fijo: r ? pesos(fijoConImpuestos(r)) : 0,
    notas,
  }
  return { cliente, cuotas: [cuota] }
}

// Internet ---------------------------------------------------------------------------------------

/** Wiltel y Personal. Alcanza con el texto del mail; el PDF además dice el período del abono. */
export function leerInternet(texto: string) {
  const t = enUnaLinea(texto)
  const aPagar = /Total (?:Facturado|a pagar):?\s*\$\s*([\d.,]*\d)/i.exec(t)?.[1]
  const vto = /Vencimiento:?\s*(\d{2}\/\d{2}\/\d{4})/i.exec(t)?.[1]
  if (!aPagar) throw new Error('no encontré el total')
  const vto1 = fechaSegura(vto, 'el vencimiento')
  const cuota: Cuota = {
    cuota: '',
    desde: `${mesDe(vto1)}-01`,
    hasta: ultimoDia(mesDe(vto1)),
    consumo: null,
    vto1,
    monto1: leerMonto(aPagar),
    vto2: '',
    monto2: 0,
    fijo: 0,
    notas: ['Período supuesto: el mes del vencimiento'],
  }
  const abono = /Per[ií]odo de Abono:?\s*(\d{2})\/(\d{2}) al (\d{2})\/(\d{2})/i.exec(t)
  if (abono) {
    // El año no está: sale de la fecha de emisión.
    const emision = leerFecha(/Fecha de Emisi[oó]n\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i.exec(t)?.[1])
    const anio = Number((emision || vto1).slice(0, 4))
    const cruza = Number(abono[4]) < Number(abono[2])
    cuota.desde = `${anio}-${abono[2]}-${abono[1]}`
    cuota.hasta = `${anio + Number(cruza)}-${abono[4]}-${abono[3]}`
    cuota.notas = [`Abono del ${abono[1]}/${abono[2]} al ${abono[3]}/${abono[4]}`]
  }
  return { cuotas: [cuota], conAbono: Boolean(abono) }
}

// El archivo -------------------------------------------------------------------------------------

/** `2026-12 Luz Depto 1 (cons. 27-08 a 26-10).pdf`: siempre por el mes en que vence. */
export function nombreDelPdf({ servicio, medidorDe, cuotas }: Leida): string {
  const [b] = cuotas
  if (!b) throw new Error('la boleta no tiene cuotas')
  const corta = (f: Fecha) => `${f.slice(8, 10)}-${f.slice(5, 7)}`
  const mes = (f: Fecha) => (NOMBRES_MES[Number(f.slice(5, 7)) - 1] ?? '').slice(0, 3)
  let detalle = `cons. ${corta(b.desde)} a ${corta(b.hasta)}`
  if (servicio === 'Gas' && b.cuota) detalle += `, liq ${b.cuota}`
  if (servicio === 'Agua') {
    detalle = `bim. ${dos(Math.ceil(Number(b.desde.slice(5, 7)) / 2))} ${mes(b.desde)}-${mes(b.hasta)}`
  }
  if (servicio === 'Internet') {
    detalle = b.notas.some((n) => n.startsWith('Abono'))
      ? `abono ${corta(b.desde)} a ${corta(b.hasta)}`
      : `vence ${corta(b.vto1)}`
  }
  const unidad = medidorDe === CASA ? 'Casa' : medidorDe
  return `${mesDe(b.vto1)} ${servicio} ${unidad} (${detalle}).pdf`
}

/** `cuota 1 vence el 11/02/2027, $33.447` */
export const contarCuota = (c: CuotaDelMail, i: number) =>
  `cuota ${i + 1} vence el ${fechaLarga(c.vto1)}, ${plata(c.monto1)} y centavos`
