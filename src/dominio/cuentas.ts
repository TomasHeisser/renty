import { ddmm, type Fecha, type Mes, mesDe, primerDia, sumarMeses } from './fechas.ts'
import { PESO, TOLERANCIA } from './plata.ts'
import type { Cierre, Datos, Movimiento } from './tipos.ts'
import { hecho } from './tipos.ts'

// Cuánta plata tiene que haber en el banco y en efectivo, según lo cargado.

export type PorCuenta = { banco: number; efectivo: number }
export const total = (c: PorCuenta) => c.banco + c.efectivo
const mas = (a: PorCuenta, b: PorCuenta): PorCuenta => ({
  banco: a.banco + b.banco,
  efectivo: a.efectivo + b.efectivo,
})
const nada = (): PorCuenta => ({ banco: 0, efectivo: 0 })

/** Cómo se repartió entre las dos cuentas algo ya cobrado o pagado. */
export function porCuenta(m: Pick<Movimiento, 'monto' | 'cuenta' | 'efectivoMixto'>): PorCuenta {
  const efectivo =
    m.cuenta === 'Efectivo' ? m.monto : m.cuenta === 'Mixto' ? (m.efectivoMixto ?? 0) : 0
  return { banco: m.monto - efectivo, efectivo }
}

export type MesDeCaja = {
  mes: Mes
  /** Con cuánto arrancó: lo que había de verdad al cerrar el anterior, o lo que debería haber. */
  inicial: PorCuenta
  entro: number
  salio: number
  ajustes: number
  esperado: PorCuenta
  real?: PorCuenta
  cerrado: boolean
  cerradoEl?: Fecha
  /** Está cerrado, pero algo cambió después y ya no coincide. */
  descuadrado: boolean
}

/** Un mes de caja tras otro, desde el saldo inicial hasta el que se pide. */
export function mesesDeCaja(datos: Datos, hasta: Mes): MesDeCaja[] {
  const { fechaInicial, bancoInicial, efectivoInicial } = datos.config
  const movs = new Map<Mes, Movimiento[]>()
  for (const m of datos.movimientos) {
    if (!hecho(m) || m.fecha < fechaInicial) continue
    const mes = mesDe(m.fecha)
    movs.set(mes, [...(movs.get(mes) ?? []), m])
  }
  const lista: MesDeCaja[] = []
  let inicial: PorCuenta = { banco: bancoInicial, efectivo: efectivoInicial }
  for (let mes = mesDe(fechaInicial); mes <= hasta; mes = sumarMeses(mes, 1)) {
    let esperado = inicial
    let entro = 0
    let salio = 0
    for (const m of movs.get(mes) ?? []) {
      const partes = porCuenta(m)
      const signo = m.tipo === 'Ingreso' ? 1 : -1
      if (signo > 0) entro += m.monto
      else salio += m.monto
      esperado = mas(esperado, { banco: signo * partes.banco, efectivo: signo * partes.efectivo })
    }
    let ajustado = nada()
    for (const a of datos.ajustes) {
      if (a.mes !== mes) continue
      ajustado = mas(ajustado, {
        banco: a.cuenta === 'Banco' ? a.monto : 0,
        efectivo: a.cuenta === 'Efectivo' ? a.monto : 0,
      })
    }
    esperado = mas(esperado, ajustado)
    const cierre = datos.cierres.find((c) => c.id === mes)
    const real = cierre?.real
    lista.push({
      mes,
      inicial,
      entro,
      salio,
      ajustes: total(ajustado),
      esperado,
      cerrado: real !== undefined,
      descuadrado:
        real !== undefined &&
        // Lo que tiene que coincidir es el total: entre el banco y el efectivo la plata va y viene.
        Math.abs(total(real) - total(esperado)) >= PESO,
      ...(real && { real }),
      ...(cierre?.cerradoEl && { cerradoEl: cierre.cerradoEl }),
    })
    inicial = real ?? esperado
  }
  return lista
}

/** Un mes de caja. Antes del saldo inicial no hay: devuelve el primero. */
export function mesDeCaja(datos: Datos, mes: Mes): MesDeCaja {
  const primero = mesDe(datos.config.fechaInicial)
  const lista = mesesDeCaja(datos, mes < primero ? primero : mes)
  return lista[lista.length - 1] as MesDeCaja
}

export const estaCerrado = (datos: Pick<Datos, 'cierres'>, mes: Mes) =>
  datos.cierres.some((c) => c.id === mes && c.real !== undefined)
export const cierreDe = (datos: Pick<Datos, 'cierres'>, mes: Mes): Cierre | undefined =>
  datos.cierres.find((c) => c.id === mes)

/**
 * El mes contra el que se compara la plata de un día. Si ese mes ya se cerró antes de terminar, lo
 * que se paga después se registra en el siguiente, así que la plata de hoy está ahí.
 */
export function mesDeControl(datos: Datos, dia: Fecha): Mes {
  const mes = mesDe(dia)
  const siguiente = sumarMeses(mes, 1)
  const cierre = cierreDe(datos, mes)
  return cierre?.real && cierre.cerradoEl && !estaCerrado(datos, siguiente) ? siguiente : mes
}

/** Lo que debería haber hoy en cada cuenta. */
export const esperadoHoy = (datos: Datos, dia: Fecha): PorCuenta =>
  mesDeCaja(datos, mesDeControl(datos, dia)).esperado

export type Pasaje = { monto: number; desde: 'Banco' | 'Efectivo'; hacia: 'Banco' | 'Efectivo' }

/**
 * Si a una cuenta le falta y a la otra le sobra, la parte que se compensa es plata que se pasó de una
 * a la otra. Lo que queda es la diferencia de verdad.
 */
export function separarPasaje(diferencia: PorCuenta): { pasaje: Pasaje | null; resto: PorCuenta } {
  const { banco: b, efectivo: e } = diferencia
  if (!((b < 0 && e > 0) || (b > 0 && e < 0))) return { pasaje: null, resto: diferencia }
  const monto = Math.min(Math.abs(b), Math.abs(e))
  const desde = b < 0 ? 'Banco' : 'Efectivo'
  const signo = desde === 'Banco' ? 1 : -1
  return {
    pasaje: { monto, desde, hacia: desde === 'Banco' ? 'Efectivo' : 'Banco' },
    resto: { banco: b + signo * monto, efectivo: e - signo * monto },
  }
}

/** Un mes que ya se cerró antes de terminar: lo que se paga después va al 1° del siguiente. */
export type Movida = { fecha: Fecha; real: Fecha; mes: Mes; cerradoEl: Fecha }

/**
 * Tomás suele cerrar unos días antes de fin de mes. Lo que cobra o paga desde ese día no estaba en el
 * recuento del cierre: se registra el 1° del mes siguiente, y se guarda el día real.
 */
export function moverPorCierre(fecha: Fecha, datos: Pick<Datos, 'cierres'>): Movida | null {
  const mes = mesDe(fecha)
  const cierre = cierreDe(datos, mes)
  if (!cierre?.real || !cierre.cerradoEl || fecha < cierre.cerradoEl) return null
  const siguiente = sumarMeses(mes, 1)
  if (estaCerrado(datos, siguiente)) return null
  return { fecha: primerDia(siguiente), real: fecha, mes, cerradoEl: cierre.cerradoEl }
}

/** Lo de antes del saldo inicial ya estaba en la plata que se contó ese día. */
export const avisoDeInicio = (fecha: Fecha, datos: Pick<Datos, 'config'>) =>
  fecha < datos.config.fechaInicial
    ? `Es de antes del ${ddmm(datos.config.fechaInicial)}: no cambia el saldo`
    : ''

export const esCero = (centavos: number) => Math.abs(centavos) < TOLERANCIA
