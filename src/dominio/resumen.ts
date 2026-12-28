import { type Mes, nombreMes, sumarMeses } from './fechas.ts'
import { agrupar, elMes } from './inicio.ts'
import {
  ALQUILER_PROPIO,
  type Datos,
  falta,
  LOCALES,
  type Movimiento,
  movido,
  sumar,
  type Tipo,
} from './tipos.ts'

export type Renglon = { nombre: string; monto: number; detalle?: string[] }
export type Resumen = {
  mes: Mes
  historial: boolean
  entro: number
  salio: number
  ingresos: Renglon[]
  gastos: Renglon[]
  deben: Renglon[]
}

/** En Locales, cada inquilino por separado. */
function deDonde(m: Movimiento): string {
  const inquilino = m.unidad === LOCALES && /·\s*(.+?)\s*\(neto/i.exec(m.concepto)
  return inquilino ? `${m.unidad} · ${inquilino[1]}` : m.unidad
}

/** Lo que corresponde a un mes. Alquiler propio suma en "Salió", pero no se muestra. */
export function resumenDelMes(datos: Datos, mes: Mes): Resumen {
  const viejo = datos.historial.find((h) => h.id === mes)
  if (viejo) {
    const renglones = (tipo: Tipo) =>
      viejo.filas
        .filter((f) => f.tipo === tipo)
        .map((f) => ({
          nombre: f.categoria,
          monto: f.monto,
          detalle: f.detalle.split(' · ').filter(Boolean),
        }))
        .sort((a, b) => b.monto - a.monto)
    const ingresos = renglones('Ingreso')
    const gastos = renglones('Gasto')
    return {
      mes,
      historial: true,
      entro: sumar(ingresos, (r) => r.monto),
      salio: sumar(gastos, (r) => r.monto),
      ingresos,
      gastos: gastos.filter((g) => g.nombre !== ALQUILER_PROPIO),
      deben: [],
    }
  }
  const { entro, salio } = elMes(datos, mes)
  const delMes = datos.movimientos.filter((m) => m.periodo === mes)
  const hastaElMes = datos.movimientos.filter((m) => m.tipo === 'Ingreso' && m.periodo <= mes)
  return {
    mes,
    historial: false,
    entro,
    salio,
    ingresos: agrupar(
      delMes.filter((m) => m.tipo === 'Ingreso'),
      deDonde,
      movido,
    ),
    gastos: agrupar(
      delMes.filter((m) => m.tipo === 'Gasto' && m.categoria !== ALQUILER_PROPIO),
      (m) => m.categoria,
      movido,
    ),
    deben: agrupar(hastaElMes, (m) => `${m.unidad} · ${m.persona}`, falta),
  }
}

/** Los meses con algo para mostrar, del más nuevo al más viejo. */
export function mesesConDatos(datos: Datos, hasta: Mes): Mes[] {
  const meses = new Set([
    ...datos.historial.map((h) => h.id),
    ...datos.movimientos.map((m) => m.periodo),
  ])
  return [...meses].filter((m) => m <= hasta).sort((a, b) => b.localeCompare(a))
}

export type ResumenAnual = {
  anio: string
  meses: { mes: Mes; entro: number; salio: number }[]
  entro: number
  salio: number
  ingresos: Renglon[]
  gastos: Renglon[]
}

/**
 * El año entero, con Alquiler propio como un renglón más: así los gastos suman el total. De enero a octubre
 * de 2026 hay solo totales por categoría, por eso los ingresos van por categoría.
 */
export function resumenDelAnio(datos: Datos, anio: string): ResumenAnual {
  const meses = Array.from({ length: 12 }, (_, i) => sumarMeses(`${anio}-01`, i)).map((mes) => {
    const { entro, salio } = resumenDelMes(datos, mes)
    return { mes, entro, salio }
  })
  const renglones = (tipo: Tipo): Renglon[] => {
    const grupos = new Map<string, number>()
    const contar = (nombre: string, monto: number) => {
      if (monto) grupos.set(nombre, (grupos.get(nombre) ?? 0) + monto)
    }
    const viejos = datos.historial.filter((h) => h.id.startsWith(anio))
    const conHistorial = new Set(viejos.map((h) => h.id))
    for (const f of viejos.flatMap((h) => h.filas))
      if (f.tipo === tipo) contar(f.categoria, f.monto)
    for (const m of datos.movimientos) {
      if (m.tipo !== tipo || !m.periodo.startsWith(anio) || conHistorial.has(m.periodo)) continue
      contar(m.categoria, movido(m))
    }
    return [...grupos]
      .map(([nombre, monto]) => ({ nombre, monto }))
      .sort((a, b) => b.monto - a.monto)
  }
  return {
    anio,
    meses: meses.filter((m) => m.entro || m.salio),
    entro: sumar(meses, (m) => m.entro),
    salio: sumar(meses, (m) => m.salio),
    ingresos: renglones('Ingreso'),
    gastos: renglones('Gasto'),
  }
}

export const tituloDelResumen = (r: Resumen) => `Resumen de ${nombreMes(r.mes)}`
