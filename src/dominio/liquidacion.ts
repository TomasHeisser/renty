import { type BoletaCompleta, estaCompleta, partesDelDepto } from './boletas.ts'
import { estaCerrado } from './cuentas.ts'
import { diasEntre, type Fecha, fechaLarga, mesDe, nombreMes, sumarDias } from './fechas.ts'
import { nuevoId } from './ids.ts'
import { plataEntera, redondearArriba } from './plata.ts'
import { plural } from './textos.ts'
import { Aviso, type Cambio, type Datos, type Plan, type Servicio, sumar } from './tipos.ts'

/*
 * Cuando alguien se va, sus últimas boletas llegan uno o dos meses después. Se le cobra un estimado
 * antes de que se vaya y ahí termina: si después da distinto, la diferencia es de la casa.
 */

export type RenglonEstimado = {
  servicio: Servicio
  /** Lo que gastó por día en su última boleta. */
  porDia: number
  dias: number
  monto: number
  explicacion: string
}

/** Lo que falta facturar de cada servicio hasta el día en que se va. */
export function estimarSalida(datos: Datos, contrato: string, salida: Fecha): RenglonEstimado[] {
  const c = datos.contratos.find((x) => x.id === contrato)
  if (!c) return []
  const { redondeo } = datos.config
  return (['Luz', 'Gas', 'Agua'] as const).flatMap((servicio) => {
    const suyas = datos.boletas
      .filter((b): b is BoletaCompleta => b.estado === 'cargada' && estaCompleta(b))
      .filter((b) => b.servicio === servicio && (b.reparto?.cobrar[c.unidad] ?? 0) > 0)
      .filter((b) => parteDe(datos, b, c.unidad, c.inquilino).monto > 0)
      .sort((a, b) => b.hasta.localeCompare(a.hasta))
    const ultima = suyas[0]
    if (!ultima) return []
    // Un período puede venir en dos cuotas: cada una cobra la mitad del mismo consumo.
    const cuotas = suyas.filter((b) => b.desde === ultima.desde && b.hasta === ultima.hasta)
    const deCuantas = Math.max(cuotas.length, Number(/de (\d+)/.exec(ultima.cuota)?.[1] ?? 1))
    const porCuota =
      sumar(cuotas, (b) => parteDe(datos, b, c.unidad, c.inquilino).monto) / cuotas.length
    const diasSuyos = parteDe(datos, ultima, c.unidad, c.inquilino).dias
    if (!diasSuyos) return []
    const porDia = (porCuota * deCuantas) / diasSuyos
    const entrada = c.entrada || ultima.hasta
    // Desde lo último que ya pagó: su boleta o, si después se quedó, su liquidación anterior.
    const desde = [sumarDias(entrada, -1), ultima.hasta, c.liquidada ?? ''].sort().at(-1) ?? ''
    const dias = Math.max(0, diasEntre(desde, salida))
    const cubierta = c.liquidada !== undefined && c.liquidada >= ultima.hasta
    const cuotasQueFaltan = cubierta ? 0 : deCuantas - cuotas.length
    const total = porDia * dias + porCuota * cuotasQueFaltan
    if (total <= 0) return []
    const explicacion = [
      `${plataEntera(porDia)} por día × ${plural(dias, 'día')}`,
      cuotasQueFaltan ? `más la cuota que falta de ${plataEntera(porCuota)}` : '',
    ]
      .filter(Boolean)
      .join(', ')
    return [{ servicio, porDia, dias, monto: redondearArriba(total, redondeo), explicacion }]
  })
}

function parteDe(datos: Datos, b: BoletaCompleta, unidad: string, inquilino: string) {
  const suyas = b.reparto
    ? partesDelDepto(b, unidad, b.reparto, datos).filter(
        (p) => p.inquilino === inquilino && !p.estimado,
      )
    : []
  return { monto: sumar(suyas, (p) => p.monto), dias: sumar(suyas, (p) => p.dias) }
}

/** Carga el estimado para cobrarlo, y marca que lo que llegue después lo pone la casa. */
export function liquidar(
  datos: Datos,
  contrato: string,
  montos: { servicio: Servicio; monto: number }[],
  ahora = Date.now(),
): Plan {
  const c = datos.contratos.find((x) => x.id === contrato)
  if (!c?.salida) throw new Aviso('Primero marcá qué día se va.')
  if (c.liquidada && c.liquidada >= c.salida)
    throw new Aviso(`${c.inquilino} ya tiene su liquidación de salida.`)
  const conMonto = montos.filter((m) => m.monto > 0)
  if (!conMonto.length) throw new Aviso('Falta el monto.')
  // Se cobra antes de que se vaya: corresponde al mes de la salida.
  const mes = mesDe(c.salida)
  if (estaCerrado(datos, mes)) throw new Aviso(`${nombreMes(mes)} ya está cerrado.`)
  const { salida } = c
  return {
    cambios: [
      { en: 'contratos', id: c.id, dato: { ...c, liquidada: salida } },
      ...conMonto.map(({ servicio, monto }, i): Cambio => {
        const id = nuevoId('m')
        return {
          en: 'movimientos',
          id,
          dato: {
            id,
            orden: ahora + i,
            fecha: salida,
            periodo: mes,
            unidad: c.unidad,
            persona: c.inquilino,
            categoria: 'Reintegro servicios',
            concepto: `${servicio} estimado hasta el ${fechaLarga(salida)}`,
            tipo: 'Ingreso',
            monto,
            estado: 'Pendiente',
            cuenta: '',
            notas: 'Liquidación de salida',
            parteDe: '',
          },
        }
      }),
    ],
    mensaje: `Liquidación de ${c.inquilino}: ${plataEntera(sumar(conMonto, (m) => m.monto))} para cobrar`,
  }
}
