import type { Mes } from './fechas.ts'
import { nombreMes } from './fechas.ts'
import { plataEntera } from './plata.ts'
import {
  ALQUILER_PROPIO,
  type Datos,
  falta,
  hecho,
  llano,
  type Movimiento,
  raizDe,
  sumar,
  type Tipo,
} from './tipos.ts'

/** Un movimiento como se ve en la lista. Las partes de un pago partido van juntas, en uno solo. */
export type Item = {
  id: string
  /** El que se abre: lo que falta o, si ya está todo, la última parte. */
  m: Movimiento
  titulo: string
  /** Lo que aclara el concepto, entre paréntesis: el consumo, la cuota. */
  detalle: string
  partes: Movimiento[]
  /** El total de todas las partes. */
  total: number
  /** Lo que falta, o el total si no falta nada. */
  monto: number
  estado: 'Debe' | 'Vencido' | 'Pendiente' | 'Parcial' | 'Anulado' | 'Cobrado' | 'Pagado'
  atrasado: boolean
}

export { raizDe }

/** `Gas febrero (cons. 31/10–31/12, liq. 1)` → el nombre por un lado y el detalle por el otro. */
export function partirConcepto(concepto: string) {
  const limpio = concepto.replace(/\s*\(saldo\)\s*$/i, '')
  const partes = /^(.+?)\s*\((.+)\)(.*)$/.exec(limpio)
  if (!partes) return { titulo: limpio, detalle: '' }
  const [, titulo = '', adentro = '', cola = ''] = partes
  const detalle = adentro.charAt(0).toUpperCase() + adentro.slice(1) + cola
  return { titulo, detalle }
}

export function armarItems(movimientos: Movimiento[], hoy: string, mes: Mes): Item[] {
  const grupos = new Map<string, Movimiento[]>()
  for (const m of movimientos) {
    const clave = raizDe(m)
    const grupo = grupos.get(clave)
    if (grupo) grupo.push(m)
    else grupos.set(clave, [m])
  }
  return [...grupos].map(([id, partes]) => {
    const pendiente = partes.find((p) => falta(p) > 0)
    const m =
      pendiente ?? [...partes].sort((a, b) => b.fecha.localeCompare(a.fecha))[0] ?? partes[0]
    if (!m) throw new Error('Un grupo sin partes')
    const total = sumar(partes, (p) => (p.estado === 'Anulado' && partes.length > 1 ? 0 : p.monto))
    const vencio = pendiente !== undefined && m.fecha < hoy
    const estado: Item['estado'] = !pendiente
      ? m.estado
      : partes.some(hecho)
        ? 'Parcial'
        : vencio
          ? m.tipo === 'Ingreso'
            ? 'Debe'
            : 'Vencido'
          : 'Pendiente'
    return {
      id,
      m,
      ...partirConcepto(m.concepto),
      partes,
      total,
      monto: pendiente ? sumar(partes, falta) : total,
      estado,
      atrasado: pendiente !== undefined && m.periodo < mes,
    }
  })
}

export type Filtros = {
  texto?: string
  ver?: 'pendientes' | 'ingresos' | 'gastos' | ''
  unidad?: string
  persona?: string
  categoria?: string
}

export const COLUMNAS = [
  'fecha',
  'concepto',
  'unidad',
  'persona',
  'cuenta',
  'estado',
  'monto',
] as const
export type Columna = (typeof COLUMNAS)[number]
export type Orden = { columna: Columna; hacia: 'asc' | 'desc' }
export const ORDEN_COMUN: Orden = { columna: 'fecha', hacia: 'desc' }

const valorDe = (i: Item, columna: Columna): string | number => {
  if (columna === 'monto') return i.m.tipo === 'Ingreso' ? i.monto : -i.monto
  if (columna === 'fecha') return i.m.fecha
  if (columna === 'concepto') return llano(i.titulo)
  if (columna === 'estado') return i.estado
  return llano(i.m[columna])
}

function ordenar(items: Item[], { columna, hacia }: Orden): Item[] {
  const sentido = hacia === 'asc' ? 1 : -1
  const comun = columna === 'fecha' && hacia === 'desc'
  return [...items].sort((a, b) => {
    // Lo de Tomás no se mezcla con lo de la casa: va al final del mes.
    if (comun && a.m.categoria !== b.m.categoria) {
      if (a.m.categoria === ALQUILER_PROPIO) return 1
      if (b.m.categoria === ALQUILER_PROPIO) return -1
    }
    const [x, y] = [valorDe(a, columna), valorDe(b, columna)]
    const orden =
      typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    return orden * sentido || b.m.fecha.localeCompare(a.m.fecha) || b.m.orden - a.m.orden
  })
}

const cumple = (m: Movimiento, { ver, unidad, persona, categoria }: Filtros) =>
  (!unidad || m.unidad === unidad) &&
  (!persona || m.persona === persona) &&
  (!categoria || m.categoria === categoria) &&
  (ver !== 'ingresos' || m.tipo === 'Ingreso') &&
  (ver !== 'gastos' || m.tipo === 'Gasto')

/** Lo atrasado de otros meses y lo de este, ya filtrado y ordenado. */
export function movimientosDelMes(
  datos: Datos,
  mes: Mes,
  hoy: string,
  filtros: Filtros,
  orden: Orden,
) {
  const elegidos = datos.movimientos.filter(
    (m) => cumple(m, filtros) && (m.periodo === mes || (falta(m) > 0 && m.periodo < mes)),
  )
  // Un pago partido se ve entero, aunque una parte sea de otro mes.
  const raices = new Set(elegidos.map(raizDe))
  const items = armarItems(
    datos.movimientos.filter((m) => raices.has(raizDe(m))),
    hoy,
    mes,
  ).filter((i) => filtros.ver !== 'pendientes' || falta(i.m) > 0)
  return {
    atrasados: ordenar(
      items.filter((i) => i.atrasado),
      orden,
    ),
    delMes: ordenar(
      items.filter((i) => !i.atrasado),
      orden,
    ),
  }
}

export type Encontrado = {
  mes: Mes
  items: Item[]
  /** Del historial, que solo tiene totales con su detalle. */
  viejos: { tipo: Tipo; categoria: string; detalle: string; monto: number }[]
}

/** Busca en todos los meses: por lo que fue, quién, dónde, la categoría, las notas o el monto. */
export function buscarEnTodo(datos: Datos, hoy: string, filtros: Filtros): Encontrado[] {
  const palabras = llano(filtros.texto ?? '')
    .split(' ')
    .filter(Boolean)
  if (!palabras.length) return []
  const tiene = (...textos: string[]) => {
    const todo = llano(textos.join(' '))
    const numeros = todo.replace(/[.$]/g, '')
    return palabras.every((p) => todo.includes(p) || numeros.includes(p.replace(/[.$]/g, '')))
  }
  const porMes = new Map<Mes, Encontrado>()
  const en = (mes: Mes) => {
    const ya = porMes.get(mes) ?? { mes, items: [], viejos: [] }
    porMes.set(mes, ya)
    return ya
  }
  const elegidos = datos.movimientos.filter(
    (m) =>
      cumple(m, filtros) &&
      (filtros.ver !== 'pendientes' || falta(m) > 0) &&
      tiene(
        m.concepto,
        m.persona,
        m.unidad,
        m.categoria,
        m.notas,
        plataEntera(m.monto),
        nombreMes(m.periodo),
      ),
  )
  const raices = new Set(elegidos.map(raizDe))
  const items = armarItems(
    datos.movimientos.filter((m) => raices.has(raizDe(m))),
    hoy,
    '',
  )
  for (const item of ordenar(items, ORDEN_COMUN)) en(item.m.periodo).items.push(item)

  if (!filtros.unidad && !filtros.persona && filtros.ver !== 'pendientes') {
    for (const { id: mes, filas } of datos.historial) {
      for (const f of filas) {
        if (filtros.ver === 'ingresos' && f.tipo !== 'Ingreso') continue
        if (filtros.ver === 'gastos' && f.tipo !== 'Gasto') continue
        if (filtros.categoria && f.categoria !== filtros.categoria) continue
        for (const uno of f.detalle.split(' · ')) {
          if (tiene(uno, f.categoria, nombreMes(mes))) {
            en(mes).viejos.push({ tipo: f.tipo, categoria: f.categoria, detalle: uno, monto: 0 })
          }
        }
      }
    }
  }
  return [...porMes.values()].sort((a, b) => b.mes.localeCompare(a.mes))
}
