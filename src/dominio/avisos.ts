import { mismoMedidor, nombreBoleta, subeLaLuz } from './boletas.ts'
import { verContratos } from './contratos.ts'
import { mesesDeCaja } from './cuentas.ts'
import {
  ddmm,
  diasEntre,
  type Fecha,
  fechaLarga,
  mayuscula,
  mesDe,
  nombreCorto,
  nombreMes,
  sumarMeses,
} from './fechas.ts'
import { plural } from './textos.ts'
import { type Boleta, type Datos, falta } from './tipos.ts'

export type Aviso = { id: string; texto: string; ir: string; urgente?: boolean }

const DIA_DE_LA_TASA = 10
const DIAS_DEL_SEGURO = 15

const HORA = 3_600_000
const DIA = 24 * HORA

/** Lo que trabaja por detrás falla en silencio: si hace rato que no hace lo suyo, se dice. */
export function avisosDelServicio(
  { mail, respaldo }: { mail?: { cuando: number }; respaldo?: { cuando?: number; error?: string } },
  ahora = Date.now(),
): Aviso[] {
  const avisos: Aviso[] = []
  const viejo = (id: string, texto: string) =>
    avisos.push({ id, texto, ir: '/configuracion', urgente: true })
  if (mail && ahora - mail.cuando > DIA)
    viejo('sin-mail', 'Hace más de un día que no se lee el mail')
  if (respaldo?.error) viejo('sin-respaldo', 'No se pudo hacer el último respaldo')
  else if (respaldo?.cuando && ahora - respaldo.cuando > 3 * DIA) {
    viejo('sin-respaldo', 'Hace más de tres días que no se hace el respaldo')
  }
  return avisos
}

/** Lo que conviene mirar hoy. */
export function avisosDeHoy(datos: Datos, hoy: Fecha): Aviso[] {
  const avisos: Aviso[] = []
  const mes = mesDe(hoy)

  for (const m of mesesDeCaja(datos, mes)) {
    if (!m.descuadrado) continue
    avisos.push({
      id: `reajustar-${m.mes}`,
      texto: `${mayuscula(nombreMes(m.mes))} dejó de coincidir después del cierre`,
      ir: `/cierre/${m.mes}`,
      urgente: true,
    })
  }

  const porRevisar = new Set(
    datos.boletas.filter((b) => b.estado === 'porRevisar').map((b) => b.grupo),
  ).size
  if (porRevisar) {
    avisos.push({
      id: 'por-revisar',
      texto: `${plural(porRevisar, 'boleta')} por revisar`,
      ir: '/boletas',
    })
  }

  for (const c of verContratos(datos, hoy)) {
    if (!c.tocaAumento || !c.proximo) continue
    avisos.push({
      id: `aumento-${c.id}`,
      texto: `Aumento de ${c.inquilino} el ${ddmm(c.proximo)}`,
      ir: `/contratos/${c.id}`,
    })
  }

  for (const b of boletasQueFaltan(datos, hoy)) {
    avisos.push({
      id: `falta-${b.servicio}-${b.medidorDe}`,
      texto: `No llegó la boleta de ${nombreBoleta(b).toLowerCase()} de ${nombreCorto(mes)}`,
      ir: '/boletas',
    })
  }

  const tasa = datos.movimientos.some(
    (m) => m.categoria === 'Tasa urbana' && m.periodo === mes && m.estado !== 'Anulado',
  )
  if (!tasa && Number(hoy.slice(8)) >= DIA_DE_LA_TASA) {
    avisos.push({
      id: 'tasa',
      texto: `Falta cargar la tasa urbana de ${nombreCorto(mes)}`,
      ir: '/cargar?categoria=Tasa+urbana',
    })
  }

  for (const b of datos.boletas) {
    if (b.estado !== 'cargada' || !b.vto1 || mesDe(b.vto1) !== mes) continue
    const sinPagar = datos.movimientos.some(
      (m) => m.vinculo?.de === 'boleta' && m.vinculo.id === b.id && m.tipo === 'Gasto' && falta(m),
    )
    const texto = sinPagar && subeLaLuz(b, datos.boletas)
    if (texto) avisos.push({ id: `sube-${b.id}`, texto, ir: `/boletas/${b.id}` })
  }

  for (const s of datos.seguros) {
    const dias = diasEntre(hoy, s.hasta)
    if (dias > DIAS_DEL_SEGURO) continue
    avisos.push({
      id: `seguro-${s.id}`,
      texto: `${s.concepto}: ${dias < 0 ? 'venció' : 'vence'} el ${fechaLarga(s.hasta)}`,
      ir: '/contratos',
      ...(dias < 0 && { urgente: true }),
    })
  }
  return avisos
}

/**
 * Las que tendrían que vencer este mes y no llegaron: hubo una del mismo medidor en alguno de los dos
 * meses anteriores, y este mes todavía no.
 */
export function boletasQueFaltan(datos: Datos, hoy: Fecha): Boleta[] {
  const mes = mesDe(hoy)
  const desde = sumarMeses(mes, -2)
  const faltan: Boleta[] = []
  for (const b of datos.boletas) {
    if (b.estado !== 'cargada' || !b.vto1) continue
    const suMes = mesDe(b.vto1)
    if (suMes < desde || suMes >= mes || faltan.some((f) => mismoMedidor(f, b))) continue
    const llego = datos.boletas.some(
      (o) => mismoMedidor(o, b) && (!o.vto1 || mesDe(o.vto1) >= mes) && o.id !== b.id,
    )
    if (!llego) faltan.push(b)
  }
  return faltan
}
