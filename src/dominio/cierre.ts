import { iguales, nuevoAjuste } from './cobros.ts'
import { alquileresDe, aplicar, crearAlquileres, textoEsperan } from './contratos.ts'
import {
  cierreDe,
  esCero,
  esperadoHoy,
  estaCerrado,
  mesDeCaja,
  mesDeControl,
  mesesDeCaja,
  type Pasaje,
  type PorCuenta,
  separarPasaje,
  total,
} from './cuentas.ts'
import {
  ddmm,
  type Fecha,
  type Mes,
  mayuscula,
  mesDe,
  nombreCorto,
  nombreMes,
  primerDia,
  problemaDeFecha,
  sumarMeses,
  ultimoDia,
} from './fechas.ts'
import { conSigno, PESO, plataEntera } from './plata.ts'
import {
  type Ajuste,
  Aviso,
  type Cambio,
  type Cierre,
  type CuentaReal,
  type Datos,
  falta,
  hecho,
  limpio,
  type Movimiento,
  type OrigenAjuste,
  type Plan,
} from './tipos.ts'

/** Más que esto en una cuenta es un error de tipeo. */
const TOPE = 10_000_000_000 * PESO

const restar = (a: PorCuenta, b: PorCuenta): PorCuenta => ({
  banco: a.banco - b.banco,
  efectivo: a.efectivo - b.efectivo,
})

function revisarReal(real: PorCuenta) {
  if (!(real.banco >= 0) || !(real.efectivo >= 0)) {
    throw new Aviso('Escribí cuánto hay en el banco y en efectivo (0 si no hay nada).')
  }
  if (real.banco > TOPE || real.efectivo > TOPE) {
    throw new Aviso('Ese monto es demasiado grande: fijate si sobra un cero.')
  }
}

/** `faltan $12.500`, `sobran $500` o `coincide` */
export const textoDiferencia = (n: number) =>
  esCero(n) ? 'coincide' : `${n > 0 ? 'sobran' : 'faltan'} ${plataEntera(Math.abs(n))}`

type Extra = { nota?: string; diaReal?: Fecha }

/** No es una diferencia ni cambia el total: solo dice en cuál de las dos está la plata. No se muestra. */
export const esPasaje = (a: Ajuste) =>
  a.origen === 'pasaje' ||
  a.origen === 'pasajeCierre' ||
  a.origen === 'pasajeCorreccion' ||
  a.nota.startsWith('Pasaje del ')

/** El par de ajustes de un pasaje: suman cero, así el total no cambia. */
function anotarPasaje(p: Pasaje, fecha: Fecha, origen: OrigenAjuste, extra: Extra = {}): Cambio[] {
  const { nota = '', diaReal } = extra
  return ([[p.desde, -p.monto] as const, [p.hacia, p.monto] as const] as const).map(
    ([cuenta, monto]) =>
      nuevoAjuste({
        fecha,
        monto,
        cuenta,
        origen,
        nota: `Pasaje del ${p.desde.toLowerCase()} al ${p.hacia.toLowerCase()}${nota}`,
        ...(diaReal && { diaReal }),
      }),
  )
}

const CUENTAS = [
  ['Banco', 'banco'],
  ['Efectivo', 'efectivo'],
] as const

// Controlar saldos -------------------------------------------------------------------------------

/** Compara lo que hay con lo que debería haber, sin guardar nada. */
export function comparar(real: PorCuenta, esperado: PorCuenta) {
  const diferencia = restar(real, esperado)
  return { diferencia, total: total(diferencia), ...separarPasaje(diferencia) }
}

/** El último control guardado, contra lo que debería haber habido en ese momento. */
export function ultimoControl(datos: Datos) {
  const control = datos.cierres
    // Dos del mismo día, antes y después de cerrar: vale el del mes que sigue.
    .toSorted((a, b) => b.id.localeCompare(a.id))
    .flatMap((c) => c.control ?? [])
    .sort((a, b) => b.fecha.localeCompare(a.fecha))[0]
  if (!control) return null
  return { ...control, ...comparar(control, control.esperado) }
}

/**
 * Anota lo que hay hoy. No cierra el mes ni manda la diferencia a ajuste. Lo que se pasó de una cuenta
 * a la otra se acomoda solo, sin avisar: lo que importa es el total.
 */
export function guardarControl(datos: Datos, real: PorCuenta, hoy: Fecha): Plan {
  revisarReal(real)
  const mes = mesDeControl(datos, hoy)
  const { esperado } = mesDeCaja(datos, mes)
  const { pasaje, total: diferencia } = comparar(real, esperado)
  const cerrado = estaCerrado(datos, mes)
  const adelantado = mes !== mesDe(hoy)
  const fecha = adelantado ? primerDia(mes) : hoy
  const anota = pasaje && !cerrado
  const signo = pasaje?.desde === 'Banco' ? -1 : 1
  const conPasaje: PorCuenta = anota
    ? {
        banco: esperado.banco + signo * pasaje.monto,
        efectivo: esperado.efectivo - signo * pasaje.monto,
      }
    : esperado
  const dato: Cierre = {
    ...cierreDe(datos, mes),
    id: mes,
    control: { fecha: hoy, banco: real.banco, efectivo: real.efectivo, esperado: conPasaje },
  }
  return {
    cambios: [
      { en: 'cierres', id: mes, dato },
      ...(anota ? anotarPasaje(pasaje, fecha, 'pasaje', adelantado ? { diaReal: hoy } : {}) : []),
    ],
    mensaje: `Control guardado: ${textoDiferencia(diferencia)}`,
  }
}

// Cerrar -----------------------------------------------------------------------------------------

/** El primer mes que falta cerrar. */
export function primeroAbierto(datos: Datos): Mes {
  let mes = mesDe(datos.config.fechaInicial)
  while (estaCerrado(datos, mes)) mes = sumarMeses(mes, 1)
  return mes
}

/** Por qué no se puede cerrar un mes, o `''`. */
export function porQueNoCerrar(datos: Datos, mes: Mes, hoy: Fecha): string {
  if (estaCerrado(datos, mes)) return `${mayuscula(nombreMes(mes))} ya está cerrado.`
  const primero = primeroAbierto(datos)
  if (mes > primero) return `Primero hay que cerrar ${nombreMes(primero)}.`
  return mes > mesDe(hoy) ? `${mayuscula(nombreMes(mes))} todavía no empezó.` : ''
}

export type AlCierre = {
  /** Lo que había al terminar el mes. */
  real: PorCuenta
  /** Lo que entró menos lo que salió desde entonces. */
  despues: number
  /** Plata que después del cierre cambió de cuenta: sin esto, una quedaría en negativo. */
  pasaje: Pasaje | null
}

/**
 * La plata se cuenta el día en que se cierra. Si el mes ya terminó, ahí también está lo que se movió
 * después: se descuenta, para que no parezca una diferencia ni se sume otra vez en el mes siguiente.
 */
export function alCierre(datos: Datos, mes: Mes, contado: PorCuenta, hoy: Fecha): AlCierre {
  const actual = mesDe(hoy)
  if (mes >= actual) return { real: contado, despues: 0, pasaje: null }
  const despues = restar(mesDeCaja(datos, actual).esperado, mesDeCaja(datos, mes).esperado)
  const real = restar(contado, despues)
  if (total(real) < 0) {
    throw new Aviso(
      `Desde que terminó ${nombreMes(mes)} entró más de lo que hay ahora. Fijate si falta cargar algo.`,
    )
  }
  const monto = Math.max(0, -real.banco, -real.efectivo)
  if (!monto) return { real, despues: total(despues), pasaje: null }
  const falta = real.banco < 0 ? 'Banco' : 'Efectivo'
  const sobra = falta === 'Banco' ? 'Efectivo' : 'Banco'
  return {
    real:
      falta === 'Banco'
        ? { banco: 0, efectivo: real.efectivo - monto }
        : { banco: real.banco - monto, efectivo: 0 },
    despues: total(despues),
    pasaje: { monto, desde: falta, hacia: sobra },
  }
}

/** Un control sirve para cerrar solo si desde entonces no se movió nada. */
export const controlVigente = (datos: Datos, hoy: Fecha) => {
  const control = ultimoControl(datos)
  return control && esCero(total(control.esperado) - total(esperadoHoy(datos, hoy)))
    ? control
    : null
}

export type PedidoCierre = {
  mes: Mes
  /** Lo que hay el día en que se cierra, aunque el mes haya terminado antes. */
  real: PorCuenta
  /** Se cierra unos días antes de que termine. */
  aunqueNoTermino?: boolean
  /** Crea también los alquileres del mes siguiente. */
  preparar: boolean
}

export function cerrar(datos: Datos, pedido: PedidoCierre, hoy: Fecha): Plan {
  const { mes } = pedido
  revisarReal(pedido.real)
  const motivo = porQueNoCerrar(datos, mes, hoy)
  if (motivo) throw new Aviso(motivo)
  if (mes === mesDe(hoy) && !pedido.aunqueNoTermino) {
    throw new Aviso(`${mayuscula(nombreMes(mes))} todavía no terminó.`)
  }
  const { real, pasaje } = alCierre(datos, mes, pedido.real, hoy)
  const { resto, total: diferencia } = comparar(real, mesDeCaja(datos, mes).esperado)
  const fecha = ultimoDia(mes)
  const partes: string[] = []
  const cambios: Cambio[] = [
    { en: 'cierres', id: mes, dato: { ...cierreDe(datos, mes), id: mes, real, cerradoEl: hoy } },
    ...(pasaje ? anotarPasaje(pasaje, hoy, 'pasaje') : []),
  ]
  for (const [cuenta, clave] of CUENTAS) {
    const monto = resto[clave]
    if (!monto) continue
    cambios.push(nuevoAjuste({ fecha, monto, cuenta, origen: 'cierre', nota: notaCierre(mes) }))
  }
  if (diferencia) partes.push(`ajuste de ${conSigno(diferencia)}`)
  const siguiente = sumarMeses(mes, 1)
  if (pedido.preparar && !estaCerrado(datos, siguiente)) {
    const alquileres = alquileresDe(datos, siguiente)
    if (alquileres.some((a) => !a.ya && !a.espera)) {
      const nuevo = crearAlquileres(datos, siguiente)
      cambios.push(...nuevo.cambios)
      partes.push(nuevo.mensaje)
    } else if (textoEsperan(alquileres)) partes.push(textoEsperan(alquileres))
  }
  return {
    cambios,
    mensaje: `${mayuscula(nombreMes(mes))} cerrado${partes.length ? ` · ${partes.join(' · ')}` : ' · coincide justo'}`,
  }
}

const notaCierre = (mes: Mes) => `Cierre de ${nombreMes(mes)}`

/** Los meses cerrados tienen que coincidir después de un cambio. */
function comprobar(datos: Datos, cambios: Cambio[], meses: Mes[]) {
  const despues = mesesDeCaja(aplicar(datos, cambios), meses.at(-1) ?? '')
  for (const mes of meses) {
    if (despues.find((m) => m.mes === mes)?.descuadrado) {
      throw new Aviso(`${mayuscula(nombreMes(mes))} no quedaría en cero. No se guardó nada.`)
    }
  }
}

// Corregir un mes cerrado ------------------------------------------------------------------------

/**
 * Cambia el banco o el efectivo que se contó al cerrar. La diferencia va al ajuste de ese cierre. Si el
 * mes siguiente también está cerrado, recibe el ajuste contrario: así los dos siguen dando cero.
 */
export function corregirCierre(datos: Datos, mes: Mes, real: PorCuenta): Plan {
  revisarReal(real)
  const cierre = cierreDe(datos, mes)
  if (!cierre?.real) throw new Aviso(`${mayuscula(nombreMes(mes))} no está cerrado.`)
  const siguiente = sumarMeses(mes, 1)
  const sigueCerrado = estaCerrado(datos, siguiente)
  const meses = sigueCerrado ? [mes, siguiente] : [mes]
  for (const m of meses) {
    if (mesDeCaja(datos, m).descuadrado) {
      throw new Aviso(`Primero hay que reajustar ${nombreMes(m)}, que dejó de coincidir.`)
    }
  }
  if (iguales(real, cierre.real)) throw new Aviso('Son los mismos montos que ya estaban.')
  const { resto, total: diferencia } = comparar(real, cierre.real)
  const fecha = ultimoDia(mes)
  const cambios: Cambio[] = [{ en: 'cierres', id: mes, dato: { ...cierre, real } }]
  const nota = `corrección de ${nombreMes(mes)}`
  for (const [cuenta, clave] of CUENTAS) {
    const monto = resto[clave]
    if (!monto) continue
    const deEseCierre = datos.ajustes.find(
      (a) => a.mes === mes && a.origen === 'cierre' && a.cuenta === cuenta,
    )
    cambios.push(
      deEseCierre
        ? {
            en: 'ajustes',
            id: deEseCierre.id,
            dato: { ...deEseCierre, monto: deEseCierre.monto + monto },
          }
        : nuevoAjuste({ fecha, monto, cuenta, origen: 'cierre', nota: notaCierre(mes) }),
    )
    if (sigueCerrado) {
      cambios.push(
        nuevoAjuste({
          fecha: ultimoDia(siguiente),
          monto: -monto,
          cuenta,
          origen: 'compensaCorreccion',
          nota: `Compensa la ${nota}`,
        }),
      )
    }
  }
  comprobar(datos, cambios, meses)
  return {
    cambios,
    mensaje: `${mayuscula(nombreMes(mes))} corregido${diferencia ? ` · ajuste de ${conSigno(diferencia)}` : ''}`,
  }
}

/** Un mes cerrado que dejó de coincidir vuelve a dar cero. */
export function reajustar(datos: Datos, mes: Mes): Plan {
  const m = mesDeCaja(datos, mes)
  if (!m.real || !m.descuadrado) throw new Aviso(`${mayuscula(nombreMes(mes))} coincide.`)
  const { resto, total: diferencia } = comparar(m.real, m.esperado)
  const cambios = CUENTAS.filter(([, clave]) => resto[clave] !== 0).map(([cuenta, clave]) =>
    nuevoAjuste({
      fecha: ultimoDia(mes),
      monto: resto[clave],
      cuenta,
      origen: 'reajuste',
      nota: `Reajuste de ${nombreMes(mes)}`,
    }),
  )
  comprobar(datos, cambios, [mes])
  return {
    cambios,
    mensaje: `${mayuscula(nombreMes(mes))} reajustado: ${conSigno(diferencia)}`,
  }
}

// Reabrir ----------------------------------------------------------------------------------------

const DEL_CIERRE: OrigenAjuste[] = [
  'cierre',
  'pasajeCierre',
  'pasajeCorreccion',
  'compensaCorreccion',
  'compensa',
  'reajuste',
]

/** Solo el último mes cerrado, y solo si lo cerró la app. */
export function sePuedeReabrir(datos: Datos, mes: Mes): boolean {
  const cierre = cierreDe(datos, mes)
  if (!cierre?.real || !cierre.cerradoEl) return false
  return !datos.cierres.some((c) => c.id > mes && c.real)
}

export type PlanReabrir = Plan & {
  borra: Ajuste[]
  quedan: Ajuste[]
  /** Lo que se había registrado el 1° del mes siguiente y vuelve a su día. */
  vuelven: (Movimiento | Ajuste)[]
}

export function reabrir(datos: Datos, mes: Mes): PlanReabrir {
  const cierre = cierreDe(datos, mes)
  if (!cierre || !sePuedeReabrir(datos, mes)) {
    throw new Aviso('Solo se puede reabrir el último mes que cerraste.')
  }
  const { real: _, cerradoEl = '', ...abierto } = cierre
  const primero = primerDia(sumarMeses(mes, 1))
  const vuelve = (x: { fecha: Fecha; diaReal?: Fecha }) =>
    x.fecha === primero &&
    x.diaReal !== undefined &&
    mesDe(x.diaReal) === mes &&
    x.diaReal >= cerradoEl
  const delMes = datos.ajustes.filter((a) => a.mes === mes)
  const borra = delMes.filter((a) => DEL_CIERRE.includes(a.origen))
  const movimientos = datos.movimientos.filter((m) => hecho(m) && vuelve(m))
  const ajustes = datos.ajustes.filter(vuelve)
  const enSuDia = <T extends { fecha: Fecha; diaReal?: Fecha }>({ diaReal, ...x }: T) => ({
    ...x,
    fecha: diaReal ?? x.fecha,
  })
  const cambios: Cambio[] = [
    { en: 'cierres', id: mes, dato: abierto },
    ...borra.map((a): Cambio => ({ en: 'ajustes', id: a.id, dato: null })),
    ...ajustes.map(
      (a): Cambio => ({
        en: 'ajustes',
        id: a.id,
        dato: { ...enSuDia(a), mes } as Ajuste,
      }),
    ),
    ...movimientos.map(
      (m): Cambio => ({
        en: 'movimientos',
        id: m.id,
        dato: enSuDia(m) as Movimiento,
      }),
    ),
  ]
  return {
    cambios,
    mensaje: `${mayuscula(nombreMes(mes))} reabierto`,
    borra,
    quedan: delMes.filter((a) => !borra.includes(a)),
    vuelven: [...movimientos, ...ajustes],
  }
}

// Ajustes a mano ---------------------------------------------------------------------------------

export type CamposAjuste = { fecha: Fecha; monto: number; cuenta: CuentaReal; nota: string }

const revisarAbierto = (datos: Datos, mes: Mes) => {
  if (estaCerrado(datos, mes)) {
    throw new Aviso(
      `${mayuscula(nombreMes(mes))} está cerrado. Para cambiarlo, corregí o reabrí el cierre.`,
    )
  }
}

export function guardarAjuste(datos: Datos, id: string | null, campos: CamposAjuste): Plan {
  const problema = problemaDeFecha(campos.fecha)
  if (problema) throw new Aviso(problema)
  if (!campos.monto) throw new Aviso('Falta el monto.')
  if (campos.fecha < datos.config.fechaInicial) {
    throw new Aviso('Es de antes del saldo inicial: no cambiaría nada.')
  }
  const mes = mesDe(campos.fecha)
  revisarAbierto(datos, mes)
  const nota = limpio(campos.nota)
  const mensaje = `Ajuste de ${conSigno(campos.monto)} en ${campos.cuenta.toLowerCase()} el ${ddmm(campos.fecha)}`
  if (!id) return { cambios: [nuevoAjuste({ ...campos, nota, origen: 'manual' })], mensaje }
  const antes = datos.ajustes.find((a) => a.id === id)
  if (!antes) throw new Aviso('Ese ajuste ya no está.')
  revisarAbierto(datos, antes.mes)
  const dato: Ajuste = { ...antes, ...campos, nota, mes }
  if (iguales(antes, dato)) throw new Aviso('No cambiaste nada.')
  if (antes.fecha !== dato.fecha) delete dato.diaReal
  return { cambios: [{ en: 'ajustes', id, dato }], mensaje }
}

export function borrarAjuste(datos: Datos, id: string): Plan {
  const a = datos.ajustes.find((x) => x.id === id)
  if (!a) throw new Aviso('Ese ajuste ya no está.')
  revisarAbierto(datos, a.mes)
  return {
    cambios: [{ en: 'ajustes', id, dato: null }],
    mensaje: `Ajuste borrado: ${conSigno(a.monto)}`,
  }
}

/** Lo que hay que mirar antes de cerrar: quién queda debiendo y qué falta pagar. */
export const pendientesHasta = (datos: Datos, mes: Mes, tipo: Movimiento['tipo']) =>
  datos.movimientos.filter((m) => m.tipo === tipo && falta(m) > 0 && m.periodo <= mes)

/** `Cerrar diciembre y preparar enero` */
export const tituloDeCierre = (mes: Mes, preparar: boolean) =>
  `Cerrar ${nombreCorto(mes)}${preparar ? ` y preparar ${nombreCorto(sumarMeses(mes, 1))}` : ''}`
