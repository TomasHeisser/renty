import { diaNum, type Fecha, fechaDeDia } from './fechas.ts'
import { redondearArriba } from './plata.ts'
import {
  CASA,
  type ConceptoRegla,
  DEPTOS,
  type Ocupacion,
  type Regla,
  UNIDADES_GAS,
} from './tipos.ts'

/*
 * El gas llega en una sola boleta para toda la casa.
 *
 * - El cargo fijo se divide en cuatro partes iguales. Cada depto paga la suya por los días en que hubo
 *   gente, y el resto lo pone la casa.
 * - El consumo se reparte por puntos × días, según quién vivía cada día.
 * - Cada inquilino paga fijo + consumo, redondeado una sola vez hacia arriba.
 */

/** El valor de una regla en un día: la última que empezó ese día o antes. */
export function valorDeRegla(
  reglas: Regla[],
  servicio: Regla['servicio'],
  unidad: string,
  concepto: ConceptoRegla,
  dia: Fecha,
): number {
  let mejor: Regla | undefined
  for (const r of reglas) {
    if (r.servicio !== servicio || r.unidad !== unidad || r.concepto !== concepto) continue
    if (r.desde <= dia && (!mejor || r.desde >= mejor.desde)) mejor = r
  }
  return mejor?.valor ?? 0
}

/** Quién había en una unidad ese día. Sin nada cargado, `undefined`. */
export function ocupacionDelDia(ocupacion: Ocupacion[], unidad: string, dia: Fecha) {
  let mejor: Ocupacion | undefined
  for (const o of ocupacion) {
    if (o.unidad === unidad && o.desde <= dia && (!mejor || o.desde >= mejor.desde)) mejor = o
  }
  return mejor
}

export function puntosDe(
  reglas: Regla[],
  unidad: string,
  personas: number,
  calefactor: boolean,
  dia: Fecha,
): number {
  const valor = (concepto: ConceptoRegla) => valorDeRegla(reglas, 'Gas', unidad, concepto, dia)
  const base =
    personas > 0
      ? valor('Puntos con 1 persona') + (personas - 1) * valor('Puntos por persona extra')
      : valor('Puntos vacía')
  return base + (calefactor ? valor('Calefactor') : 0)
}

export type ParteDelGas = {
  diasOcupado: number
  fijo: number
  consumo: number
  monto: number
  /** Redondeado, solo para mostrar. */
  pctConsumo: number
}
export type RepartoGas = {
  consumo: number
  unidades: Record<string, ParteDelGas>
  sinOcupacion: string[]
}

export function repartirGas(gas: {
  desde: Fecha
  hasta: Fecha
  total: number
  fijo: number
  reglas: Regla[]
  ocupacion: Ocupacion[]
  redondeo: number
  /** % del consumo de cada depto, puestos a mano. */
  pctManual?: Record<string, number>
}): RepartoGas {
  const { desde, total, fijo, reglas, ocupacion, redondeo, pctManual } = gas
  // El primer día no cuenta: es el de la lectura anterior.
  const inicio = diaNum(desde)
  const dias = diaNum(gas.hasta) - inicio
  const consumoTotal = total - fijo
  const puntos: Record<string, number> = {}
  const ocupado: Record<string, number> = {}
  const sinOcupacion = new Set<string>()
  let todos = 0
  for (const unidad of UNIDADES_GAS) {
    puntos[unidad] = 0
    ocupado[unidad] = 0
    for (let n = 1; n <= dias; n++) {
      const o = ocupacionDelDia(ocupacion, unidad, fechaDeDia(inicio + n))
      if (!o) sinOcupacion.add(unidad)
      const personas = o?.personas ?? 0
      if (personas > 0) ocupado[unidad] += 1
      // Las reglas son las que valían cuando empezó el consumo.
      const suma = puntosDe(reglas, unidad, personas, o?.calefactor ?? false, desde)
      puntos[unidad] += suma
      todos += suma
    }
  }

  const unidades: Record<string, ParteDelGas> = {}
  let cobrado = 0
  let fijoDeptos = 0
  let consumoDeptos = 0
  let pctDeptos = 0
  for (const unidad of DEPTOS) {
    const manual = pctManual?.[unidad]
    const consumo =
      manual !== undefined
        ? (consumoTotal * manual) / 100
        : todos
          ? (consumoTotal * (puntos[unidad] ?? 0)) / todos
          : 0
    const diasOcupado = ocupado[unidad] ?? 0
    const parte = valorDeRegla(reglas, 'Gas', unidad, 'Parte del cargo fijo', desde)
    const suFijo = (fijo * parte * diasOcupado) / dias
    const monto = suFijo + consumo > 0 ? redondearArriba(suFijo + consumo, redondeo) : 0
    const pctConsumo = consumoTotal ? Math.round((consumo / consumoTotal) * 100) : 0
    cobrado += monto
    fijoDeptos += suFijo
    consumoDeptos += consumo
    pctDeptos += pctConsumo
    unidades[unidad] = { diasOcupado, fijo: suFijo, consumo, monto, pctConsumo }
  }
  unidades[CASA] = {
    diasOcupado: ocupado[CASA] ?? 0,
    fijo: fijo - fijoDeptos,
    consumo: consumoTotal - consumoDeptos,
    monto: total - cobrado,
    pctConsumo: 100 - pctDeptos,
  }
  return { consumo: consumoTotal, unidades, sinOcupacion: [...sinOcupacion] }
}
