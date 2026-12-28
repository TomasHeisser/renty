// Las fechas son textos 'aaaa-mm-dd' y los meses 'aaaa-mm': se comparan y se ordenan solos, y no
// dependen de la hora ni de la zona del dispositivo.

export type Fecha = string
export type Mes = string

export const NOMBRES_MES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const

const MS_DIA = 86_400_000
const dos = (n: number) => String(n).padStart(2, '0')

/** Número de día, para contar días sin errores de horario. */
export function diaNum(fecha: Fecha): number {
  return Math.round(Date.parse(`${fecha}T00:00:00Z`) / MS_DIA)
}

export function fechaDeDia(numero: number): Fecha {
  return new Date(numero * MS_DIA).toISOString().slice(0, 10)
}

export const sumarDias = (fecha: Fecha, dias: number): Fecha => fechaDeDia(diaNum(fecha) + dias)
export const diasEntre = (desde: Fecha, hasta: Fecha) => diaNum(hasta) - diaNum(desde)

/** El día de hoy en el reloj del dispositivo. */
export function hoyEs(ahora = new Date()): Fecha {
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`
}

export const mesDe = (fecha: Fecha): Mes => fecha.slice(0, 7)
export const primerDia = (mes: Mes): Fecha => `${mes}-01`
export const diaDelMes = (mes: Mes, dia: number): Fecha => `${mes}-${dos(dia)}`

export function sumarMeses(mes: Mes, cuantos: number): Mes {
  const [a = 0, m = 1] = mes.split('-').map(Number)
  const total = a * 12 + (m - 1) + cuantos
  return `${Math.floor(total / 12)}-${dos((((total % 12) + 12) % 12) + 1)}`
}

export const ultimoDia = (mes: Mes): Fecha => sumarDias(primerDia(sumarMeses(mes, 1)), -1)

/** La misma fecha, unos meses después. El 31 pasa al último día si ese mes es más corto. */
export function sumarMesesFecha(fecha: Fecha, meses: number): Fecha {
  const mes = sumarMeses(mesDe(fecha), meses)
  const ultimo = ultimoDia(mes)
  const mismo = `${mes}-${fecha.slice(8)}`
  return mismo > ultimo ? ultimo : mismo
}

export const mesesEntre = (desde: Mes, hasta: Mes) => {
  const n = (m: Mes) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7))
  return n(hasta) - n(desde)
}

/** `diciembre` */
export const nombreCorto = (mes: Mes): string => NOMBRES_MES[Number(mes.slice(5, 7)) - 1] ?? ''
/** `diciembre 2026` */
export const nombreMes = (mes: Mes): string => `${nombreCorto(mes)} ${mes.slice(0, 4)}`
/** `dic 26` */
export const etiquetaMes = (mes: Mes) => `${nombreCorto(mes).slice(0, 3)} ${mes.slice(2, 4)}`
/** `09/12` */
export const ddmm = (fecha: Fecha | undefined) =>
  fecha ? `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}` : ''
/** `Venció el 09/12`, `Vence hoy` */
export const venceEl = (fecha: Fecha, hoy: Fecha) =>
  fecha === hoy ? 'Vence hoy' : `${fecha < hoy ? 'Venció' : 'Vence'} el ${ddmm(fecha)}`
/** `09/12/2026` */
export const fechaLarga = (fecha: Fecha | undefined) =>
  fecha ? `${ddmm(fecha)}/${fecha.slice(0, 4)}` : ''

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
/** `martes 9` */
export const nombreDia = (fecha: Fecha) =>
  `${DIAS[new Date(`${fecha}T00:00:00Z`).getUTCDay()]} ${Number(fecha.slice(8))}`

export const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

const ANIO_MIN = 2000
const ANIO_MAX = 2100

/** Qué tiene de malo una fecha escrita a mano, o `''` si está bien. */
export function problemaDeFecha(texto: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto)
  if (!partes) return 'Falta la fecha.'
  if (Number.isNaN(Date.parse(`${texto}T00:00:00Z`)) || fechaDeDia(diaNum(texto)) !== texto) {
    return `La fecha ${partes[3]}/${partes[2]}/${partes[1]} no existe.`
  }
  const anio = Number(partes[1])
  if (anio < ANIO_MIN || anio > ANIO_MAX) return 'Revisá el año de la fecha.'
  return ''
}
export const esFecha = (texto: string | undefined): texto is Fecha =>
  texto !== undefined && problemaDeFecha(texto) === ''
