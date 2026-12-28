import { aDescontar, pendientesDe } from './cobros.ts'
import { ddmm, type Fecha, fechaLarga, type Mes } from './fechas.ts'
import { plataEntera } from './plata.ts'
import { type Datos, falta, INMOBILIARIA, type Movimiento, sumar } from './tipos.ts'

/** El mensaje que se le manda a alguien con lo que debe hasta un mes. */
export function estadoDeCuenta(datos: Datos, persona: string, hasta: Mes, hoy: Fecha) {
  const debe = pendientesDe(datos, persona).filter((m) => m.periodo <= hasta)
  const descuentos = aDescontar(datos, persona).filter((m) => m.periodo <= hasta)
  const total = sumar(debe, falta) - sumar(descuentos, falta)
  const cuerpo = debe.length
    ? [
        ...debe.map((m) => `- ${m.concepto}: ${plataEntera(falta(m))}`),
        ...descuentos.map((m) => `- A descontar · ${m.concepto}: −${plataEntera(falta(m))}`),
        '',
        `TOTAL: ${plataEntera(total)}`,
      ].join('\n')
    : 'No hay nada pendiente.'
  return { texto: `Pendiente al ${fechaLarga(hoy)}:\n\n${cuerpo}`, total, debe, descuentos }
}

/** El teléfono de una persona. En Locales es el de la inmobiliaria. */
export function telefonoDe(datos: Datos, persona: string): string {
  const suyos = datos.contratos
    .filter((c) => c.telefono)
    .filter((c) =>
      persona === INMOBILIARIA ? c.gestiona === 'Inmobiliaria' : c.inquilino === persona,
    )
    .sort((a, b) => b.orden - a.orden)
  return suyos[0]?.telefono ?? ''
}

/** El recibo de un cobro: `Recibí $285.000 el 05/01 por Alquiler enero.` */
export function recibo(
  cobrados: Movimiento[],
  recibido: number,
  fecha: Fecha,
  queda: number,
  descuento: { monto: number; conceptos: string[] } = { monto: 0, conceptos: [] },
) {
  const conceptos = cobrados.map((m) => m.concepto)
  const por =
    conceptos.length > 1 ? `:\n${conceptos.map((c) => `- ${c}`).join('\n')}` : ` ${conceptos[0]}.`
  const saldo = queda > 0 ? `\n\nQueda pendiente: ${plataEntera(queda)}.` : ''
  const menos = descuento.monto
    ? `\n\nDescontado: ${plataEntera(descuento.monto)} de ${descuento.conceptos.join(', ')}.`
    : ''
  const que = recibido
    ? `Recibí ${plataEntera(recibido)}`
    : `Compensamos ${plataEntera(descuento.monto)}`
  return `${que} el ${ddmm(fecha)} por${por}${menos}${saldo}`
}
