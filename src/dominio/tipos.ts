import type { Fecha, Mes } from './fechas.ts'

export type Tipo = 'Ingreso' | 'Gasto'
export type Estado = 'Pendiente' | 'Cobrado' | 'Pagado' | 'Anulado'
/** `Mixto` queda solo en lo que se volvió a juntar después de cobrarse en dos partes. */
export type Cuenta = 'Banco' | 'Efectivo' | 'Mixto' | ''
export type CuentaReal = 'Banco' | 'Efectivo'

/** De dónde sale el monto de algo pendiente: si eso cambia, el monto lo sigue. */
export type Vinculo =
  { de: 'contrato'; id: string; mitad?: boolean } | { de: 'boleta'; id: string; parte: string }

/** Todo lo guardado lleva su id y su versión, que sube con cada cambio. */
export type Guardado = { id: string; v?: number }

export type Movimiento = Guardado & {
  /** Desempata lo que tiene la misma fecha, en el orden en que se cargó. */
  orden: number
  /** Cuándo se movió la plata. Si está pendiente, cuándo vence. Define el mes de caja. */
  fecha: Fecha
  /** El mes al que corresponde, aunque se pague después. */
  periodo: Mes
  unidad: string
  persona: string
  categoria: string
  concepto: string
  tipo: Tipo
  monto: number
  estado: Estado
  cuenta: Cuenta
  notas: string
  /** En las partes de un pago partido, el id de la original. */
  parteDe: string
  /** En lo mixto, cuánto fue en efectivo. */
  efectivoMixto?: number
  vinculo?: Vinculo
  /** El monto se escribió a mano: ya no sigue al contrato ni a la boleta. */
  montoAMano?: boolean
  /** El vencimiento que tenía antes de cobrarse o pagarse. */
  vencia?: Fecha
  /** El día real, si se registró el 1° del mes siguiente porque el mes ya estaba cerrado. */
  diaReal?: Fecha
}

export type EstadoBoleta = 'porRevisar' | 'cargada' | 'descartada'
export type Servicio = 'Luz' | 'Gas' | 'Agua' | 'Internet'

export type Boleta = Guardado & {
  estado: EstadoBoleta
  servicio: Servicio
  proveedor: string
  medidorDe: string
  cuota: string
  desde: Fecha | ''
  hasta: Fecha | ''
  consumo: number | null
  vto1: Fecha | ''
  monto1: number
  vto2: Fecha | ''
  monto2: number
  /** Cargo fijo con impuestos: solo en el gas. */
  fijo: number
  link: string
  /** Las cuotas del mismo mail o PDF se revisan juntas. */
  grupo: string
  recibida: Fecha
  notas: string
  /** Se armó con los datos del mail, sin el PDF. */
  sinPdf?: boolean
  /** Hasta que no se suelte el PDF no se puede aceptar. */
  faltaPdf?: boolean
  /** El período es una estimación: no se escribe en el concepto. */
  periodoEstimado?: boolean
  /** Lo que se registró al aceptarla. */
  reparto?: Reparto
}

export type Reparto = {
  gasto: number
  /** Qué paga cada depto. Los que no pagan no figuran. */
  cobrar: Record<string, number>
  casa: number
  /** De lo de cada depto, lo que ya había pagado como estimado quien se fue: lo pone la casa. */
  estimado?: Record<string, number>
  /** `fijo`: las de antes de Renty, que conservan los porcentajes con los que se cobraron. */
  metodo: 'puntos' | 'porcentaje' | 'fijo'
  pct?: Record<string, number>
  /** % del consumo puestos a mano para esta boleta. */
  pctManual?: Record<string, number>
}

export type Contrato = Guardado & {
  orden: number
  unidad: string
  inquilino: string
  gestiona: 'Tomás' | 'Inmobiliaria'
  entrada: Fecha | ''
  indice: 'ICL' | ''
  /** El último día: cuando se va, o cuando termina el contrato. */
  salida: Fecha | ''
  telefono: string
  /**
   * Hasta qué día se le cobró un estimado de los servicios que faltaban llegar, porque se iba. Lo que
   * llegue de esos días lo paga la casa.
   */
  liquidada?: Fecha
}

/** Desde cuándo vale cada monto de un contrato. El de ahora es el último que ya empezó. */
export type Alquiler = Guardado & {
  contrato: string
  desde: Fecha
  monto: number
}

export type Ocupacion = Guardado & {
  desde: Fecha
  unidad: string
  personas: number
  calefactor: boolean
  notas: string
}

export type Regla = Guardado & {
  desde: Fecha
  servicio: 'Gas' | 'Agua'
  unidad: string
  concepto: ConceptoRegla
  valor: number
}
export type ConceptoRegla =
  | 'Parte del cargo fijo'
  | 'Puntos vacía'
  | 'Puntos con 1 persona'
  | 'Puntos por persona extra'
  | 'Calefactor'
  | '% por depto ocupado'

/** El id es el mes. */
export type Cierre = Guardado & {
  /** Cuando se cerró, lo que había de verdad. */
  real?: { banco: number; efectivo: number }
  /** El día en que se cerró. Vacío en los que se cerraron antes de la app. */
  cerradoEl?: Fecha
  control?: Control
}
export type Control = {
  fecha: Fecha
  banco: number
  efectivo: number
  /** Lo que debería haber habido en ese momento. */
  esperado: { banco: number; efectivo: number }
}

/** Por qué existe un ajuste. Reabrir un mes borra solo los que salieron de su cierre. */
export type OrigenAjuste =
  | 'manual'
  | 'sobrante'
  | 'pasaje'
  | 'cierre'
  | 'pasajeCierre'
  | 'pasajeCorreccion'
  | 'compensaCorreccion'
  | 'compensa'
  | 'reajuste'

export type Ajuste = Guardado & {
  fecha: Fecha
  /** Siempre el mes de la fecha. */
  mes: Mes
  monto: number
  cuenta: CuentaReal
  nota: string
  origen: OrigenAjuste
  diaReal?: Fecha
}

export type Seguro = Guardado & {
  concepto: string
  proveedor: string
  desde: Fecha | ''
  hasta: Fecha
  monto: number
  notas: string
}

export type Unidad = {
  nombre: string
  descripcion: string
  /** El número de cliente de la EPE. */
  epe: string
}
export type Categoria = {
  nombre: string
  tipo: Tipo
  uso: string
  /** La unidad que se propone al elegirla. Sin nada, la casa. */
  unidad?: string
  archivada?: boolean
}

export type Config = Guardado & {
  bancoInicial: number
  efectivoInicial: number
  /** Lo anterior a este día ya está en el saldo inicial. */
  fechaInicial: Fecha
  redondeo: number
  unidades: Unidad[]
  categorias: Categoria[]
  /** Los números de cuenta con los que se reconoce cada boleta. */
  cuentas: { gas: string; agua: string; internet: string }
}

/** Totales de enero a octubre de 2026, de antes de la planilla nueva. Un documento por mes. */
export type MesHistorial = Guardado & {
  filas: { tipo: Tipo; categoria: string; monto: number; detalle: string }[]
}

/** Lo que hay guardado, por lista. */
export type Listas = {
  movimientos: Movimiento
  boletas: Boleta
  contratos: Contrato
  alquileres: Alquiler
  ocupacion: Ocupacion
  reglas: Regla
  cierres: Cierre
  ajustes: Ajuste
  seguros: Seguro
  historial: MesHistorial
}
export type NombreLista = keyof Listas

export type Datos = { [Nombre in NombreLista]: Listas[Nombre][] } & { config: Config }

/** Un cambio en un dato: cómo queda completo, o `null` si se borra. */
export type Cambio =
  | { [N in NombreLista]: { en: N; id: string; dato: Listas[N] | null } }[NombreLista]
  | { en: 'config'; id: 'general'; dato: Config }

/** Lo que hay que guardar para hacer algo, y cómo contarlo. */
export type Plan = { cambios: Cambio[]; mensaje: string }

/** Algo que la persona tiene que corregir: se muestra tal cual. */
export class Aviso extends Error {}

/** Los nombres propios no están en el código: se ponen al publicar (ver `.env.example`). */
export const CASA = import.meta.env.VITE_CASA || 'Casa'
export const GENERAL = 'General'
export const DEPTOS = ['Depto 1', 'Depto 2', 'Depto 3'] as const
export const UNIDADES_GAS = [CASA, ...DEPTOS] as const
/** Lo que administra la inmobiliaria: varios contratos en una sola unidad. */
export const LOCALES = import.meta.env.VITE_LOCALES || 'Locales'
export const INMOBILIARIA = 'Inmobiliaria'
/** El alquiler de quien administra: suma en los totales, pero no se muestra en el mes. */
export const ALQUILER_PROPIO = import.meta.env.VITE_ALQUILER_PROPIO || 'Alquiler propio'
export const LEGALES = import.meta.env.VITE_LEGALES || 'Legales'
export const FAMILIA = import.meta.env.VITE_FAMILIA || 'Familia'
/** Las categorías que llegan como factura. */
export const FACTURAS = [
  'Luz',
  'Luz deptos',
  'Gas',
  'Agua',
  'Internet',
  'Tasa urbana',
  'API',
  'Seguro',
]

/** El original de un pago partido. */
export const raizDe = (m: Movimiento) => m.parteDe || m.id
export const hecho = (m: Pick<Movimiento, 'estado'>) =>
  m.estado === 'Cobrado' || m.estado === 'Pagado'
/** Lo que falta cobrar o pagar. */
export const falta = (m: Movimiento) => (m.estado === 'Pendiente' ? m.monto : 0)
/** Lo que ya se movió. */
export const movido = (m: Movimiento) => (hecho(m) ? m.monto : 0)
export const sumar = <T>(lista: T[], valor: (uno: T) => number) =>
  lista.reduce((total, uno) => total + valor(uno), 0)

/** Un texto escrito a mano, sin espacios de más. */
export const limpio = (texto: string) => texto.trim().replace(/\s+/g, ' ')
/** Para comparar textos sin mirar tildes ni mayúsculas. */
export const llano = (texto: string) =>
  limpio(texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
