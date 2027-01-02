import { rehacerPorContrato, textoIntactos } from './boletas.ts'
import { iguales, moverSaldo, valorDelVinculo } from './cobros.ts'
import { estaCerrado } from './cuentas.ts'
import {
  ddmm,
  diaDelMes,
  diasEntre,
  type Fecha,
  fechaLarga,
  type Mes,
  mesDe,
  nombreCorto,
  nombreMes,
  primerDia,
  problemaDeFecha,
  sumarDias,
  ultimoDia,
} from './fechas.ts'
import { nuevoId } from './ids.ts'
import { alquilerDe, historialDe, montoDelMes, proximoAumento } from './montos.ts'
import { plataEntera, redondearCerca } from './plata.ts'
import { ocupacionDelDia } from './reparto.ts'
import { normalizarTelefono, problemaDeTelefono } from './telefono.ts'
import {
  type Alquiler,
  Aviso,
  CASA,
  type Cambio,
  type Contrato,
  type Datos,
  GENERAL,
  hecho,
  INMOBILIARIA,
  LOCALES,
  limpio,
  llano,
  type Movimiento,
  type Plan,
  UNIDADES_GAS,
} from './tipos.ts'

/** Desde cuántos días antes se avisa y se puede confirmar un aumento. */
export const DIAS_DE_AVISO = 10
const TOPE = 100_000_000_00

export const esDeInmobiliaria = (c: Contrato) => c.gestiona === 'Inmobiliaria'
export const estaVigente = (c: Contrato, hoy: Fecha) => !c.salida || c.salida >= hoy
export const seAlquila = (unidad: string) => unidad !== CASA && unidad !== GENERAL
const llevaOcupacion = (unidad: string) =>
  unidad !== CASA && (UNIDADES_GAS as readonly string[]).includes(unidad)
const mismo = (a: string, b: string) => llano(a) === llano(b)
export const personas = (n: number) => (n === 0 ? 'vacía' : n === 1 ? '1 persona' : `${n} personas`)

export type ContratoVisto = Contrato & {
  /** Lo que vale este mes. */
  monto: number
  vigente: boolean
  proximo: Fecha | null
  /** Ya se puede confirmar el aumento. */
  tocaAumento: boolean
  terminaPronto: boolean
  puedeRenovar: boolean
  puedeIrse: boolean
}

const PRONTO = 90
const RECIEN = 62

/** Los contratos, con lo que se puede hacer con cada uno hoy. */
export function verContratos(datos: Datos, hoy: Fecha): ContratoVisto[] {
  return [...datos.contratos]
    .sort((a, b) => a.orden - b.orden)
    .map((c) => {
      const vigente = estaVigente(c, hoy)
      const proximo = proximoAumento(datos, c)
      const faltan = c.salida ? diasEntre(hoy, c.salida) : null
      const sigueEnOtro = datos.contratos.some(
        (o) =>
          o.id !== c.id &&
          o.unidad === c.unidad &&
          mismo(o.inquilino, c.inquilino) &&
          estaVigente(o, hoy),
      )
      return {
        ...c,
        vigente,
        monto: montoDelMes(datos, c.id, mesDe(hoy)) ?? 0,
        proximo,
        tocaAumento: vigente && proximo !== null && diasEntre(hoy, proximo) <= DIAS_DE_AVISO,
        terminaPronto: faltan !== null && faltan >= 0 && faltan <= PRONTO,
        // En un particular, una salida que ya pasó quiere decir que se fue. En la inmobiliaria, que la
        // renovación todavía no se confirmó.
        puedeRenovar:
          faltan !== null &&
          (vigente || (esDeInmobiliaria(c) && -faltan <= RECIEN && !sigueEnOtro)),
        puedeIrse: vigente && !esDeInmobiliaria(c) && !c.salida,
      }
    })
}

/** Las unidades que se alquilan y hoy no tienen a nadie. */
export function vacias(datos: Datos, hoy: Fecha) {
  return datos.config.unidades
    .map((u) => u.nombre)
    .filter((unidad) => {
      const suyos = datos.contratos.filter((c) => c.unidad === unidad)
      return seAlquila(unidad) && !suyos.some((c) => estaVigente(c, hoy) && empezo(c, hoy))
    })
    .map((unidad) => {
      const ultimo = datos.contratos
        .filter((c) => c.unidad === unidad && c.salida && c.salida < hoy)
        .sort((a, b) => b.salida.localeCompare(a.salida))[0]
      return { unidad, ultimo }
    })
}
const empezo = (c: Contrato, dia: Fecha) => !c.entrada || c.entrada <= dia

// Lo que depende de un contrato ------------------------------------------------------------------

/** Los datos como quedan después de unos cambios. */
export function aplicar(datos: Datos, cambios: Cambio[]): Datos {
  const nuevos: Record<string, unknown> = { ...datos }
  for (const cambio of cambios) {
    if (cambio.en === 'config') {
      nuevos.config = cambio.dato
      continue
    }
    const lista = nuevos[cambio.en] as { id: string }[]
    const otros = lista.filter((x) => x.id !== cambio.id)
    nuevos[cambio.en] = cambio.dato ? [...otros, cambio.dato] : otros
  }
  return nuevos as Datos
}

/** Pone al día los alquileres pendientes y las boletas que dependen de lo que cambió en contratos. */
function conDependientes(datos: Datos, cambios: Cambio[], contrato: Contrato, boletas = true) {
  const despues = aplicar(datos, cambios)
  const alquileres: Cambio[] = []
  const cobrados: Movimiento[] = []
  for (const m of despues.movimientos) {
    if (m.vinculo?.de !== 'contrato' || m.vinculo.id !== contrato.id) continue
    const monto = valorDelVinculo(despues, m)
    const antes = valorDelVinculo(datos, m)
    const cambio = monto !== null && antes !== null && monto !== antes
    if (m.parteDe) {
      // Cobrado en parte: lo que cambió el alquiler va al saldo.
      const delSaldo = cambio ? moverSaldo(despues, m, monto - antes) : []
      if (delSaldo) alquileres.push(...delSaldo)
      else cobrados.push(m)
      continue
    }
    if (cambio && hecho(m)) cobrados.push(m)
    if (m.estado !== 'Pendiente') continue
    if (monto !== null && monto !== m.monto) {
      alquileres.push({ en: 'movimientos', id: m.id, dato: { ...m, monto } })
    }
  }
  const suyo = (d: Datos) => d.contratos.find((c) => c.id === contrato.id)
  const cambiaSalida = suyo(datos)?.salida !== suyo(despues)?.salida
  const delReparto = boletas
    ? rehacerPorContrato(
        aplicar(despues, alquileres),
        contrato.unidad,
        cambiaSalida ? suyo(datos) : undefined,
      )
    : { cambios: [], intactos: [] }
  return {
    cambios: unir([...cambios, ...alquileres, ...delReparto.cambios]),
    intactos: [...cobrados, ...delReparto.intactos],
  }
}

/** Si algo cambia dos veces, queda la última. */
function unir(cambios: Cambio[]): Cambio[] {
  return [...new Map(cambios.map((c) => [`${c.en}/${c.id}`, c])).values()]
}

const nuevoMonto = (contrato: string, desde: Fecha, monto: number): Cambio => {
  const id = nuevoId('q')
  return { en: 'alquileres', id, dato: { id, contrato, desde, monto } }
}

const buscar = (datos: Datos, id: string): Contrato => {
  const c = datos.contratos.find((x) => x.id === id)
  if (!c) throw new Aviso('Ese contrato ya no está.')
  return c
}

const revisarMonto = (monto: number) => {
  if (!(monto > 0)) throw new Aviso('Falta el monto.')
  if (monto > TOPE) throw new Aviso('Ese monto es demasiado grande: fijate si sobra un cero.')
}

// Aumentos ---------------------------------------------------------------------------------------

/** El monto nuevo por ICL, al mil más cercano. */
export const montoConIcl = (monto: number, desde: number, hasta: number, redondeo: number) =>
  redondearCerca((monto * hasta) / desde, redondeo)

export function confirmarAumento(datos: Datos, id: string, monto: number, hoy: Fecha): Plan {
  const c = buscar(datos, id)
  const fecha = proximoAumento(datos, c)
  if (!estaVigente(c, hoy) || !fecha) throw new Aviso('Ese contrato no tiene un aumento pendiente.')
  if (diasEntre(hoy, fecha) > DIAS_DE_AVISO) {
    throw new Aviso(
      `El aumento del ${fechaLarga(fecha)} se confirma desde ${DIAS_DE_AVISO} días antes.`,
    )
  }
  revisarMonto(monto)
  const antes = historialDe(datos, id).at(-1)?.monto ?? 0
  if (monto < antes) throw new Aviso(`Es menos que ahora (${plataEntera(antes)}). Revisalo.`)
  const todo = conDependientes(datos, [nuevoMonto(id, fecha, monto)], c, false)
  return {
    cambios: todo.cambios,
    mensaje: `${c.unidad}: ${plataEntera(antes)} → ${plataEntera(monto)} desde el ${ddmm(fecha)}${textoIntactos(todo.intactos)}`,
  }
}

/** Los alquileres de después de irse ya no van. Lo cobrado no se toca: se avisa. */
function anularDespues(datos: Datos, c: Contrato, salida: Fecha) {
  const cambios: Cambio[] = []
  const detalle: string[] = []
  for (const m of datos.movimientos) {
    if (m.tipo !== 'Ingreso' || m.categoria !== 'Alquiler' || m.unidad !== c.unidad) continue
    if (!mismo(m.persona, c.inquilino) || m.periodo <= mesDe(salida)) continue
    if (m.estado === 'Pendiente') {
      cambios.push({ en: 'movimientos', id: m.id, dato: { ...m, estado: 'Anulado' } })
      detalle.push(`Se anula ${m.concepto} (${plataEntera(m.monto)})`)
    } else if (hecho(m)) {
      detalle.push(`${m.concepto} ya está cobrado: si hay que devolverlo, cargalo como gasto`)
    }
  }
  return { cambios, detalle }
}

/**
 * Al cambiar el día de salida, lo que se había hecho para ese día: la unidad vacía pasa a la fecha
 * nueva; si se queda más, vuelven los alquileres que se habían anulado, y si se va antes se anulan los
 * que siguen.
 */
function porLaSalida(datos: Datos, antes: Contrato, c: Contrato) {
  const cambios: Cambio[] = []
  const detalle: string[] = []
  if (!antes.salida || antes.salida === c.salida) return { cambios, detalle }
  const suya = datos.ocupacion.find(
    (o) =>
      o.unidad === c.unidad && o.personas === 0 && o.desde === sumarDias(antes.salida as Fecha, 1),
  )
  if (suya) {
    cambios.push({ en: 'ocupacion', id: suya.id, dato: null })
    const vacia = c.salida && sumarDias(c.salida, 1)
    if (vacia && !datos.ocupacion.some((o) => o.unidad === c.unidad && o.desde === vacia)) {
      cambios.push(ocupar(datos, c.unidad, vacia, 0, `Se fue ${c.inquilino}`))
    }
    detalle.push(
      vacia
        ? `${c.unidad} queda vacía desde el ${fechaLarga(vacia)}`
        : `${c.unidad} sigue con gente`,
    )
  }
  if (c.salida && c.salida < antes.salida) {
    const sobran = anularDespues(datos, c, c.salida)
    return {
      cambios: [...cambios, ...sobran.cambios],
      detalle: [...detalle, ...sobran.detalle],
    }
  }
  const alquileres = datos.movimientos.filter(
    (m) =>
      m.tipo === 'Ingreso' &&
      m.categoria === 'Alquiler' &&
      m.unidad === c.unidad &&
      mismo(m.persona, c.inquilino) &&
      m.periodo > mesDe(antes.salida as Fecha) &&
      (!c.salida || m.periodo <= mesDe(c.salida)),
  )
  for (const m of alquileres) {
    if (m.estado !== 'Anulado') continue
    if (alquileres.some((x) => x.periodo === m.periodo && x.estado !== 'Anulado')) continue
    cambios.push({ en: 'movimientos', id: m.id, dato: { ...m, estado: 'Pendiente' } })
    detalle.push(`Vuelve a estar pendiente ${m.concepto}`)
  }
  return { cambios, detalle }
}

export function renovar(
  datos: Datos,
  id: string,
  pedido: { salida: Fecha; monto: number; desde: Fecha },
): Plan & { detalle: string[] } {
  const c = buscar(datos, id)
  if (!c.salida) throw new Aviso('Ese contrato no tiene fecha de fin: no hay nada que renovar.')
  const problema = problemaDeFecha(pedido.salida) || problemaDeFecha(pedido.desde)
  if (problema) throw new Aviso(problema)
  if (pedido.salida <= c.salida) {
    throw new Aviso(
      `Tiene que terminar después del ${fechaLarga(c.salida)}, que es el fin de ahora.`,
    )
  }
  revisarMonto(pedido.monto)
  const nuevo: Contrato = { ...c, salida: pedido.salida }
  const otro = choca(datos, nuevo)
  if (otro) throw new Aviso(textoChoca(nuevo, otro))
  const salida = porLaSalida(datos, c, nuevo)
  const antes = historialDe(datos, id).at(-1)?.monto ?? 0
  const cambia = pedido.monto !== antes
  const cambios: Cambio[] = [
    { en: 'contratos', id, dato: nuevo },
    ...salida.cambios,
    ...(cambia ? [nuevoMonto(id, pedido.desde, pedido.monto)] : []),
  ]
  const todo = conDependientes(datos, cambios, c)
  return {
    cambios: todo.cambios,
    detalle: salida.detalle,
    mensaje:
      `${c.inquilino}: renovado hasta el ${fechaLarga(pedido.salida)}` +
      (cambia ? ` · ${plataEntera(antes)} → ${plataEntera(pedido.monto)}` : '') +
      textoIntactos(todo.intactos),
  }
}

// Quien entra ------------------------------------------------------------------------------------

export type PedidoAlta = {
  unidad: string
  inquilino: string
  telefono: string
  entrada: Fecha
  monto: number
  indice: 'ICL' | ''
  personas: number
  medioMes: boolean
}

/** Si esa unidad ya tiene a alguien en esas fechas. En Locales hay varios: se mira el mismo. */
function choca(datos: Datos, c: Contrato): Contrato | undefined {
  return datos.contratos.find((o) => {
    if (o.id === c.id || o.unidad !== c.unidad) return false
    if (c.unidad === LOCALES && !mismo(o.inquilino, c.inquilino)) return false
    // El que se va y el que entra pueden coincidir un día.
    const otroSeFueAntes = o.salida !== '' && o.salida <= c.entrada
    const entraDespues = c.salida !== '' && o.entrada !== '' && c.salida <= o.entrada
    return !otroSeFueAntes && !entraDespues
  })
}

const textoChoca = (c: Contrato, o: Contrato) =>
  `${c.unidad} ya tiene a ${o.inquilino}${o.salida ? `, hasta el ${fechaLarga(o.salida)}` : ''}.`

export function alta(datos: Datos, pedido: PedidoAlta, ahora = Date.now()) {
  const { unidad, entrada, monto, medioMes } = pedido
  if (!seAlquila(unidad) || !datos.config.unidades.some((u) => u.nombre === unidad)) {
    throw new Aviso('Elegí la unidad.')
  }
  const inquilino = limpio(pedido.inquilino)
  if (!inquilino) throw new Aviso('Falta el nombre.')
  const problema = problemaDeFecha(entrada) || problemaDeTelefono(pedido.telefono)
  if (problema) throw new Aviso(problema)
  revisarMonto(monto)
  const inmobiliaria = unidad === LOCALES
  const id = nuevoId('c')
  const contrato: Contrato = {
    id,
    orden: ahora,
    unidad,
    inquilino,
    gestiona: inmobiliaria ? 'Inmobiliaria' : 'Tomás',
    entrada,
    indice: pedido.indice,
    salida: '',
    telefono: normalizarTelefono(pedido.telefono),
  }
  const otro = choca(datos, contrato)
  if (otro) throw new Aviso(`${textoChoca(contrato, otro)} Si se va, marcalo primero.`)

  const cambios: Cambio[] = [
    { en: 'contratos', id, dato: contrato },
    nuevoMonto(id, entrada, monto),
  ]
  const detalle: string[] = []
  if (llevaOcupacion(unidad)) {
    const cuantas = pedido.personas
    if (!(cuantas >= 1 && cuantas <= 20)) throw new Aviso('Revisá cuántas personas van a vivir.')
    const actual = ocupacionDelDia(datos.ocupacion, unidad, entrada)
    if (actual?.desde !== entrada || actual.personas !== cuantas) {
      cambios.push(ocupar(datos, unidad, entrada, cuantas, `Entró ${inquilino}`))
    }
    detalle.push(`${unidad} con ${personas(cuantas)} desde el ${fechaLarga(entrada)}`)
    // Si otro se fue ese mismo día, al irse la unidad había quedado vacía desde el siguiente.
    const seFueHoy = datos.contratos.some((o) => o.unidad === unidad && o.salida === entrada)
    const vacia = datos.ocupacion.find(
      (o) => o.unidad === unidad && o.desde === sumarDias(entrada, 1) && o.personas === 0,
    )
    if (seFueHoy && vacia) cambios.push({ en: 'ocupacion', id: vacia.id, dato: null })
    const despues = datos.ocupacion.filter(
      (o) => o.unidad === unidad && o.desde > entrada && !(seFueHoy && o === vacia),
    )
    for (const o of despues) {
      detalle.push(`Ya estaba cargado ${personas(o.personas)} desde el ${fechaLarga(o.desde)}`)
    }
  }
  const mes = mesDe(entrada)
  const motivo =
    mes < mesDe(datos.config.fechaInicial)
      ? 'es de antes de la app'
      : estaCerrado(datos, mes)
        ? `${nombreMes(mes)} ya está cerrado`
        : ''
  if (motivo) detalle.push(`El primer alquiler no se crea: ${motivo}`)
  else {
    const primero = alquiler(contrato, mes, monto, ahora, medioMes)
    // Para que no figure debiendo desde antes de entrar.
    if (entrada > primero.fecha) primero.fecha = entrada
    cambios.push({ en: 'movimientos', id: primero.id, dato: primero })
    detalle.push(
      `${primero.concepto}: ${plataEntera(primero.monto)}, vence el ${ddmm(primero.fecha)}`,
    )
  }
  const todo = conDependientes(datos, cambios, contrato)
  return {
    cambios: todo.cambios,
    detalle,
    mensaje: `${inquilino} entra a ${unidad} el ${fechaLarga(entrada)}${textoIntactos(todo.intactos)}`,
  }
}

function ocupar(
  datos: Datos,
  unidad: string,
  desde: Fecha,
  cuantas: number,
  notas: string,
): Cambio {
  const mismoDia = datos.ocupacion.find((o) => o.unidad === unidad && o.desde === desde)
  const id = mismoDia?.id ?? nuevoId('o')
  const dato = { ...mismoDia, id, unidad, desde, personas: cuantas, calefactor: false, notas }
  return { en: 'ocupacion', id, dato }
}

/** El alquiler de un mes, pendiente y atado a su contrato. */
function alquiler(c: Contrato, mes: Mes, monto: number, orden: number, mitad = false): Movimiento {
  const nombre = `Alquiler ${nombreCorto(mes)}`
  const medio = mitad ? 'medio mes' : ''
  const detalle = esDeInmobiliaria(c)
    ? ` · ${c.inquilino} (neto${medio && `, ${medio}`})`
    : medio && ` (${medio})`
  return {
    id: nuevoId('m'),
    orden,
    fecha: diaDelMes(mes, 10),
    periodo: mes,
    unidad: c.unidad,
    persona: esDeInmobiliaria(c) ? INMOBILIARIA : c.inquilino,
    categoria: 'Alquiler',
    concepto: nombre + detalle,
    tipo: 'Ingreso',
    monto: alquilerDe(monto, mitad),
    estado: 'Pendiente',
    cuenta: '',
    notas: '',
    parteDe: '',
    vinculo: { de: 'contrato', id: c.id, ...(mitad && { mitad }) },
  }
}

// Quien se va ------------------------------------------------------------------------------------

export function baja(datos: Datos, id: string, salida: Fecha, hoy: Fecha) {
  const c = buscar(datos, id)
  if (esDeInmobiliaria(c)) throw new Aviso('Los de la inmobiliaria terminan en su fecha de fin.')
  if (!estaVigente(c, hoy)) throw new Aviso(`${c.inquilino} ya se había ido.`)
  const problema = problemaDeFecha(salida)
  if (problema) throw new Aviso(problema)
  if (c.entrada && salida < c.entrada) {
    throw new Aviso(`No puede irse antes de entrar (${fechaLarga(c.entrada)}).`)
  }
  const cambios: Cambio[] = [{ en: 'contratos', id, dato: { ...c, salida } }]
  const detalle: string[] = [`El alquiler de ${nombreCorto(mesDe(salida))} va entero`]
  const vacia = sumarDias(salida, 1)
  if (llevaOcupacion(c.unidad)) {
    const entra = datos.contratos.find(
      (o) =>
        o.id !== c.id &&
        o.unidad === c.unidad &&
        o.entrada !== '' &&
        o.entrada <= vacia &&
        o.entrada >= (c.entrada || salida) &&
        (!o.salida || o.salida >= vacia),
    )
    if (entra) detalle.push(`${entra.inquilino} entra el ${fechaLarga(entra.entrada)}`)
    else if (ocupacionDelDia(datos.ocupacion, c.unidad, vacia)?.personas !== 0) {
      cambios.push(ocupar(datos, c.unidad, vacia, 0, `Se fue ${c.inquilino}`))
      detalle.push(`${c.unidad} queda vacía desde el ${fechaLarga(vacia)}`)
    }
  }
  const sobran = anularDespues(datos, c, salida)
  cambios.push(...sobran.cambios)
  detalle.push(...sobran.detalle)
  const todo = conDependientes(datos, cambios, c)
  return {
    cambios: todo.cambios,
    detalle,
    mensaje: `${c.inquilino} se va el ${fechaLarga(salida)}${textoIntactos(todo.intactos)}`,
  }
}

// Correcciones -----------------------------------------------------------------------------------

export type CamposContrato = Pick<
  Contrato,
  'inquilino' | 'telefono' | 'entrada' | 'salida' | 'indice'
>

/** Corrige los datos de un contrato. Si cambia el nombre, también en lo que ya está cargado. */
export function corregirContrato(
  datos: Datos,
  id: string,
  campos: CamposContrato,
): Plan & { detalle: string[] } {
  const antes = buscar(datos, id)
  const inquilino = limpio(campos.inquilino)
  if (!inquilino) throw new Aviso('Falta el nombre.')
  const problema =
    (campos.entrada && problemaDeFecha(campos.entrada)) ||
    (campos.salida && problemaDeFecha(campos.salida)) ||
    problemaDeTelefono(campos.telefono)
  if (problema) throw new Aviso(problema)
  if (campos.salida && campos.entrada && campos.salida < campos.entrada) {
    throw new Aviso('La salida no puede ser antes de la entrada.')
  }
  const telefono = normalizarTelefono(campos.telefono)
  const contrato: Contrato = { ...antes, ...campos, inquilino, telefono }
  if (iguales(antes, contrato)) throw new Aviso('No cambiaste nada.')
  const mudaDeFechas = antes.entrada !== contrato.entrada || antes.salida !== contrato.salida
  const otro = mudaDeFechas ? choca(datos, contrato) : undefined
  if (otro) throw new Aviso(textoChoca(contrato, otro))
  const cambios: Cambio[] = [{ en: 'contratos', id, dato: contrato }]
  if (inquilino !== antes.inquilino) {
    // Lo suyo puede estar en otra unidad, como un vuelto en General, salvo que alquile en las dos.
    const enOtra = datos.contratos.some(
      (o) => o.unidad !== antes.unidad && o.inquilino === antes.inquilino,
    )
    for (const m of datos.movimientos) {
      if (enOtra && m.unidad !== antes.unidad) continue
      const suyo = m.vinculo?.de === 'contrato' && m.vinculo.id === id
      if (m.persona === antes.inquilino) {
        cambios.push({ en: 'movimientos', id: m.id, dato: { ...m, persona: inquilino } })
      } else if (suyo && m.concepto.includes(antes.inquilino)) {
        const concepto = m.concepto.replace(antes.inquilino, inquilino)
        cambios.push({ en: 'movimientos', id: m.id, dato: { ...m, concepto } })
      }
    }
  }
  const salida = porLaSalida(aplicar(datos, cambios), antes, contrato)
  cambios.push(...salida.cambios)
  const todo = conDependientes(datos, cambios, contrato, mudaDeFechas)
  return {
    cambios: todo.cambios,
    detalle: salida.detalle,
    mensaje: `${inquilino}: guardado${textoIntactos(todo.intactos)}`,
  }
}

/** Agrega, corrige o borra un monto del historial de un contrato. */
export function corregirMonto(
  datos: Datos,
  contrato: string,
  monto: { id?: string; desde: Fecha; monto: number } | { id: string; borrar: true },
): Plan {
  const c = buscar(datos, contrato)
  const suyos = historialDe(datos, contrato)
  let cambio: Cambio
  if ('borrar' in monto) {
    if (suyos.length < 2) throw new Aviso('Un contrato necesita al menos un monto.')
    cambio = { en: 'alquileres', id: monto.id, dato: null }
  } else {
    const problema = problemaDeFecha(monto.desde)
    if (problema) throw new Aviso(problema)
    revisarMonto(monto.monto)
    if (suyos.some((a) => a.id !== monto.id && mesDe(a.desde) === mesDe(monto.desde))) {
      throw new Aviso(`Ya hay un monto que empieza en ${nombreMes(mesDe(monto.desde))}.`)
    }
    const viejo = suyos.find((a) => a.id === monto.id)
    const dato: Alquiler = {
      ...viejo,
      id: monto.id ?? nuevoId('q'),
      contrato,
      desde: monto.desde,
      monto: monto.monto,
    }
    cambio = { en: 'alquileres', id: dato.id, dato }
  }
  const todo = conDependientes(datos, [cambio], c, false)
  return {
    cambios: todo.cambios,
    mensaje: `${c.unidad}: historial de alquileres corregido${textoIntactos(todo.intactos)}`,
  }
}

// Los alquileres de un mes -----------------------------------------------------------------------

export type AlquilerDelMes = {
  contrato: Contrato
  monto: number
  /** Ya está creado. */
  ya: boolean
  /** Es de la inmobiliaria y termina en este mes: se crea cuando se renueva. */
  espera: boolean
  avisos: string[]
}

const enElMes = (c: Contrato, mes: Mes) =>
  (!c.entrada || c.entrada <= ultimoDia(mes)) && (!c.salida || c.salida >= primerDia(mes))
const terminaEnElMes = (c: Contrato, mes: Mes) => c.salida !== '' && mesDe(c.salida) === mes

/** Un alquiler por contrato vigente en el mes, esté creado o no. */
export function alquileresDe(datos: Datos, mes: Mes): AlquilerDelMes[] {
  const espera = (c: Contrato) => esDeInmobiliaria(c) && terminaEnElMes(c, mes)
  const delMes = datos.contratos
    .filter((c) => {
      if (!enElMes(c, mes)) return false
      // Una renovación cargada como un contrato nuevo reemplaza al que termina.
      return !(
        espera(c) &&
        datos.contratos.some(
          (o) =>
            o.id !== c.id &&
            o.unidad === c.unidad &&
            mismo(o.inquilino, c.inquilino) &&
            enElMes(o, mes) &&
            !terminaEnElMes(o, mes),
        )
      )
    })
    .sort((a, b) => a.orden - b.orden)
  return delMes.map((c) => {
    const compartida = delMes.filter((o) => o.unidad === c.unidad).length > 1
    const ya = datos.movimientos.some((m) => {
      if (m.tipo !== 'Ingreso' || m.categoria !== 'Alquiler') return false
      if (m.periodo !== mes || m.unidad !== c.unidad) return false
      if (m.vinculo?.de === 'contrato') return m.vinculo.id === c.id
      if (!esDeInmobiliaria(c)) return !compartida || mismo(m.persona, c.inquilino)
      return llano(m.concepto).includes(llano(c.inquilino)) || /^alquileres /i.test(m.concepto)
    })
    const proximo = proximoAumento(datos, c)
    const avisos: string[] = []
    if (!ya && espera(c)) {
      avisos.push(`Termina el ${ddmm(c.salida)}: se crea cuando lo renueves en Contratos.`)
    } else {
      if (proximo && mesDe(proximo) === mes) {
        avisos.push(`Le toca aumento el ${ddmm(proximo)}: confirmalo antes de cobrar.`)
      }
      if (!esDeInmobiliaria(c) && terminaEnElMes(c, mes)) {
        avisos.push(`Se va el ${ddmm(c.salida)}: el mes va entero.`)
      }
    }
    return {
      contrato: c,
      monto: montoDelMes(datos, c.id, mes) ?? 0,
      ya,
      espera: !ya && espera(c),
      avisos,
    }
  })
}

/** Los de la inmobiliaria que terminaron hace poco y nadie renovó: su alquiler no se crea. */
export const sinRenovar = (datos: Datos, mes: Mes) =>
  datos.contratos.filter((c) => {
    if (!esDeInmobiliaria(c) || !c.salida || c.salida >= primerDia(mes)) return false
    if (diasEntre(c.salida, primerDia(mes)) > RECIEN) return false
    return !datos.contratos.some(
      (o) =>
        o.id !== c.id &&
        o.unidad === c.unidad &&
        mismo(o.inquilino, c.inquilino) &&
        enElMes(o, mes),
    )
  })

const enLista = (nombres: string[]) => new Intl.ListFormat('es').format(nombres)
export const textoEsperan = (lista: AlquilerDelMes[]) => {
  const nombres = lista.filter((a) => a.espera).map((a) => a.contrato.inquilino)
  if (!nombres.length) return ''
  return `${enLista(nombres)} ${nombres.length > 1 ? 'esperan' : 'espera'} la renovación`
}

/** Crea los alquileres del mes que todavía no están. */
export function crearAlquileres(datos: Datos, mes: Mes, ahora = Date.now()): Plan {
  if (estaCerrado(datos, mes)) throw new Aviso(`${nombreMes(mes)} ya está cerrado.`)
  const todos = alquileresDe(datos, mes)
  const nuevos = todos.filter((a) => !a.ya && !a.espera)
  const esperan = textoEsperan(todos)
  if (!nuevos.length) {
    throw new Aviso(esperan ? `${esperan}.` : `Los alquileres de ${nombreMes(mes)} ya están.`)
  }
  const cuantos = `${nuevos.length} ${nuevos.length === 1 ? 'alquiler' : 'alquileres'}`
  return {
    cambios: nuevos.map((a, i) => {
      const dato = alquiler(a.contrato, mes, a.monto, ahora + i)
      return { en: 'movimientos', id: dato.id, dato }
    }),
    mensaje: `${cuantos} de ${nombreCorto(mes)}${esperan ? ` · ${esperan}` : ''}`,
  }
}
