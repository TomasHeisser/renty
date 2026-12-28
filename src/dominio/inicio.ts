import { viejoANuevo } from './cobros.ts'
import { esDeInmobiliaria, estaVigente, seAlquila } from './contratos.ts'
import { mesDeCaja, mesDeControl, type PorCuenta } from './cuentas.ts'
import { type Fecha, type Mes, mesDe, nombreCorto } from './fechas.ts'
import { montoDelMes } from './montos.ts'
import {
  ALQUILER_PROPIO,
  type Datos,
  FACTURAS,
  falta,
  type Movimiento,
  movido,
  sumar,
  type Tipo,
} from './tipos.ts'

/** Pendiente y ya pasó su día. */
export const vencido = (m: Movimiento, hoy: Fecha) => falta(m) > 0 && m.fecha < hoy

export type Deudor = {
  persona: string
  unidades: string[]
  total: number
  movimientos: Movimiento[]
  vencido: boolean
}

/** Lo pendiente de cobro hasta un mes, por persona, de mayor a menor. */
export function deudores(datos: Datos, hasta: Mes, hoy: Fecha): Deudor[] {
  const porPersona = new Map<string, Deudor>()
  const pendientes = datos.movimientos
    .filter((m) => m.tipo === 'Ingreso' && falta(m) > 0 && m.periodo <= hasta)
    .sort(viejoANuevo)
  for (const m of pendientes) {
    const d = porPersona.get(m.persona) ?? {
      persona: m.persona,
      unidades: [],
      total: 0,
      movimientos: [],
      vencido: false,
    }
    d.total += falta(m)
    d.movimientos.push(m)
    d.vencido ||= vencido(m, hoy)
    if (!d.unidades.includes(m.unidad)) d.unidades.push(m.unidad)
    porPersona.set(m.persona, d)
  }
  return [...porPersona.values()].sort((a, b) => b.total - a.total)
}

export type EstadoUnidad = 'Debe' | 'A cobrar' | 'Al día' | 'Vacío'
export type FilaUnidad = {
  unidad: string
  inquilino: string
  alquiler: number
  debe: number
  estado: EstadoUnidad
}

/** Cómo está cada unidad que se alquila. */
export function porUnidad(datos: Datos, mes: Mes, hoy: Fecha): FilaUnidad[] {
  return datos.config.unidades
    .map((u) => u.nombre)
    .filter(seAlquila)
    .map((unidad) => {
      const contratos = datos.contratos.filter(
        (c) => c.unidad === unidad && estaVigente(c, hoy) && (!c.entrada || c.entrada <= hoy),
      )
      const pendientes = datos.movimientos.filter(
        (m) => m.tipo === 'Ingreso' && m.unidad === unidad && falta(m) > 0 && m.periodo <= mes,
      )
      const primero = contratos[0]
      const inquilino =
        contratos.length > 1
          ? `${contratos.length} inquilinos${primero && esDeInmobiliaria(primero) ? ' (inmobiliaria)' : ''}`
          : (primero?.inquilino ?? '')
      return {
        unidad,
        inquilino,
        alquiler: sumar(contratos, (c) => montoDelMes(datos, c.id, mes) ?? 0),
        debe: sumar(pendientes, falta),
        estado: pendientes.some((m) => vencido(m, hoy))
          ? 'Debe'
          : pendientes.length
            ? 'A cobrar'
            : primero
              ? 'Al día'
              : 'Vacío',
      }
    })
}

export type Saldo = PorCuenta & {
  /** `real`: lo que se contó al cerrar. `siguiente`: el mes ya se cerró y la plata está en el otro. */
  origen: 'esperado' | 'real' | 'siguiente'
  mes: Mes
}

/** Cuánta plata hay: lo que se contó al cerrar o, si está abierto, lo que debería haber. */
export function saldoDe(datos: Datos, mes: Mes, hoy: Fecha): Saldo {
  const control = mes === mesDe(hoy) ? mesDeControl(datos, hoy) : mes
  const { real, esperado } = mesDeCaja(datos, control)
  if (control !== mes) return { ...esperado, origen: 'siguiente', mes: control }
  return real ? { ...real, origen: 'real', mes } : { ...esperado, origen: 'esperado', mes }
}

const delMes = (datos: Datos, mes: Mes, tipo: Tipo) =>
  datos.movimientos.filter((m) => m.tipo === tipo && m.periodo === mes && m.estado !== 'Anulado')

/** Lo que entró y salió de lo que corresponde a un mes. Alquiler propio suma, aunque no se muestre. */
export function elMes(datos: Datos, mes: Mes) {
  const entro = sumar(delMes(datos, mes, 'Ingreso'), movido)
  const salio = sumar(delMes(datos, mes, 'Gasto'), movido)
  return { entro, salio, neto: entro - salio }
}

/** Los gastos del mes por categoría, pagados o no, sin Alquiler propio. */
export function enQueSeFue(datos: Datos, mes: Mes) {
  return agrupar(
    delMes(datos, mes, 'Gasto'),
    (m) => m.categoria,
    (m) => m.monto,
  ).filter((c) => c.nombre !== ALQUILER_PROPIO)
}

export function agrupar(
  lista: Movimiento[],
  clave: (m: Movimiento) => string,
  valor: (m: Movimiento) => number,
) {
  const grupos = new Map<string, number>()
  for (const m of lista) {
    const monto = valor(m)
    if (monto) grupos.set(clave(m), (grupos.get(clave(m)) ?? 0) + monto)
  }
  return [...grupos].map(([nombre, monto]) => ({ nombre, monto })).sort((a, b) => b.monto - a.monto)
}

/** Todo lo que falta pagar hasta un mes, por vencimiento. */
export const porPagar = (datos: Datos, hasta: Mes) =>
  datos.movimientos
    .filter((m) => m.tipo === 'Gasto' && falta(m) > 0 && m.periodo <= hasta)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.orden - b.orden)

/** Las facturas del mes que ya se pagaron. */
export const facturasPagas = (datos: Datos, mes: Mes) =>
  delMes(datos, mes, 'Gasto')
    .filter((m) => movido(m) > 0 && FACTURAS.includes(m.categoria))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.orden - b.orden)

/** `noviembre y diciembre` */
export function textoMeses(movimientos: Movimiento[]): string {
  const meses = [...new Set(movimientos.map((m) => m.periodo))].sort().map(nombreCorto)
  return new Intl.ListFormat('es').format(meses)
}
