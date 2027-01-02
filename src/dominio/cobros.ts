import { partesDelDepto } from './boletas.ts'
import { type Movida, moverPorCierre, porCuenta } from './cuentas.ts'
import {
  ddmm,
  type Fecha,
  fechaLarga,
  type Mes,
  mesDe,
  nombreCorto,
  nombreMes,
  problemaDeFecha,
} from './fechas.ts'
import { nuevoId } from './ids.ts'
import { alquilerDe, montoDelMes } from './montos.ts'
import { plataEntera, TOLERANCIA } from './plata.ts'
import {
  type Ajuste,
  Aviso,
  type Cambio,
  type Cuenta,
  type CuentaReal,
  type Datos,
  falta,
  hecho,
  limpio,
  type Movimiento,
  type Plan,
  raizDe,
  sumar,
  type Tipo,
} from './tipos.ts'

/*
 * Cobrar, pagar, cargar y corregir.
 *
 * - Un pago parcial parte la fila: lo pagado queda hecho y lo que falta, pendiente como "(saldo)".
 * - Uno mixto se reparte de lo más viejo a lo más nuevo: primero lo del banco, después el efectivo.
 * - Cuando se termina de pagar, las partes que cayeron en el mismo mes de caja se juntan de nuevo. En
 *   meses distintos no: separadas hacen que el cierre de cada mes coincida.
 * - Un mes cerrado no se toca, salvo a propósito: entonces un ajuste contrario deja su cierre igual.
 */

const sinSaldo = (concepto: string) => concepto.replace(/\s*\(saldo\)\s*$/i, '')

/** De lo más viejo a lo más nuevo. */
export const viejoANuevo = (a: Movimiento, b: Movimiento) =>
  a.periodo.localeCompare(b.periodo) || a.fecha.localeCompare(b.fecha) || a.orden - b.orden

/** Las notas de cada parte, sin repetir y hasta donde se puede guardar. */
const juntarNotas = (partes: Movimiento[]) =>
  [...new Set(partes.map((m) => m.notas).filter(Boolean))].join('\n').slice(0, 2000)

type Pago = { cuenta: CuentaReal; monto: number }

/** Las filas como van quedando. Al final se comparan con las de antes. */
class Filas {
  lista: Movimiento[]
  private raices = new Set<string>()
  private antes: Movimiento[]

  constructor(movimientos: Movimiento[]) {
    this.antes = movimientos
    this.lista = movimientos.map((m) => ({ ...m }))
  }

  buscar(id: string) {
    return this.lista.find((m) => m.id === id)
  }

  agregar(m: Omit<Movimiento, 'id'>) {
    const { v: _, ...nuevo } = m
    const con = { ...nuevo, id: nuevoId('m') }
    this.lista.push(con)
    return con
  }

  /** Cobra o paga una fila con uno o más pagos. Si queda algo, deja el saldo pendiente. */
  realizar(fila: Movimiento, pagos: Pago[], saldo: number, movida: Movida | null, fecha: Fecha) {
    const estado = fila.tipo === 'Ingreso' ? 'Cobrado' : 'Pagado'
    const dia = movida ? { fecha: movida.fecha, diaReal: movida.real } : { fecha }
    const molde = { ...fila }
    const [primero, ...otros] = pagos
    if (!primero) return
    const vencia = fila.vencia ?? fila.fecha
    Object.assign(fila, { estado, cuenta: primero.cuenta, monto: primero.monto, vencia }, dia)
    if (otros.length === 0 && saldo < TOLERANCIA) {
      if (fila.parteDe) this.raices.add(fila.parteDe)
      return
    }
    const raiz = molde.parteDe || molde.id
    const parte = { ...molde, parteDe: raiz, concepto: sinSaldo(molde.concepto), notas: '' }
    delete parte.vinculo
    fila.parteDe = raiz
    fila.concepto = parte.concepto
    otros.forEach((pago, i) => {
      const orden = molde.orden + (i + 1) / 1000
      this.agregar({ ...parte, estado, ...pago, vencia, orden, ...dia })
    })
    if (saldo >= TOLERANCIA) {
      this.agregar({
        ...parte,
        concepto: `${parte.concepto} (saldo)`,
        monto: saldo,
        orden: molde.orden + (otros.length + 1) / 1000,
      })
    }
    this.raices.add(raiz)
  }

  marcarParte(raiz: string) {
    this.raices.add(raiz)
  }

  /** Vuelve a juntar las partes que ya están todas pagas y en el mismo mes de caja. */
  juntar() {
    for (const raiz of this.raices) {
      const grupo = this.lista.filter((m) => m.parteDe === raiz)
      const principal = this.buscar(raiz)
      if (grupo.length < 2 || principal?.parteDe !== raiz || !grupo.every(hecho)) continue
      // También el mes del día real: si no, al reabrir un mes no se podría devolver cada parte al suyo.
      const caja = (m: Movimiento) => mesDe(m.fecha) + mesDe(m.diaReal ?? m.fecha)
      if (new Set(grupo.map(caja)).size !== 1) continue
      const efectivo = sumar(grupo, (m) => porCuenta(m).efectivo)
      const monto = sumar(grupo, (m) => m.monto)
      const cuenta: Cuenta = efectivo === 0 ? 'Banco' : efectivo === monto ? 'Efectivo' : 'Mixto'
      const ultima = grupo.reduce((a, b) => (b.fecha > a.fecha ? b : a))
      Object.assign(principal, {
        monto,
        cuenta,
        fecha: ultima.fecha,
        parteDe: '',
        concepto: sinSaldo(principal.concepto),
        notas: juntarNotas([principal, ...grupo]),
      })
      delete principal.efectivoMixto
      if (cuenta === 'Mixto') principal.efectivoMixto = efectivo
      delete principal.diaReal
      if (ultima.diaReal) principal.diaReal = ultima.diaReal
      this.lista = this.lista.filter((m) => m.parteDe !== raiz)
    }
  }

  /**
   * Lo que se cobró de menos pasa al saldo, y lo de más se le descuenta: el total no cambia. Devuelve
   * cómo quedó, para decirlo.
   */
  llevarAlSaldo(m: Movimiento, diferencia: number): string {
    const grupo = this.lista.filter((x) => raizDe(x) === raizDe(m))
    const saldo = grupo.find((x) => x.estado === 'Pendiente')
    if (!saldo || saldo.montoAMano) return ''
    const queda = saldo.monto + diferencia
    if (queda >= TOLERANCIA) {
      saldo.monto = queda
      return ` · el saldo queda en ${plataEntera(queda)}`
    }
    this.lista = this.lista.filter((x) => x !== saldo)
    if (grupo.length === 2) m.parteDe = ''
    return queda <= -TOLERANCIA
      ? ` · son ${plataEntera(-queda)} más que el total`
      : ' · ya no queda saldo'
  }

  /** De algo cobrado de menos, lo que falta queda pendiente, como si se hubiera cobrado en parte. */
  dejarSaldo(m: Movimiento, monto: number, vencia: Fecha) {
    const raiz = m.parteDe || m.id
    m.parteDe = raiz
    m.concepto = sinSaldo(m.concepto)
    const orden = Math.max(...this.lista.filter((x) => raizDe(x) === raiz).map((x) => x.orden))
    this.agregar({
      fecha: vencia,
      periodo: m.periodo,
      tipo: m.tipo,
      categoria: m.categoria,
      unidad: m.unidad,
      persona: m.persona,
      concepto: `${m.concepto} (saldo)`,
      monto,
      estado: 'Pendiente',
      cuenta: '',
      notas: '',
      parteDe: raiz,
      orden: orden + 1 / 1000,
    })
  }

  cambios(): Cambio[] {
    const antes = new Map(this.antes.map((m) => [m.id, m]))
    const quedan = new Set(this.lista.map((m) => m.id))
    const cambios: Cambio[] = []
    for (const m of this.lista) {
      const viejo = antes.get(m.id)
      if (!viejo || !iguales(viejo, m)) cambios.push({ en: 'movimientos', id: m.id, dato: m })
    }
    for (const id of antes.keys()) {
      if (!quedan.has(id)) cambios.push({ en: 'movimientos', id, dato: null })
    }
    return cambios
  }
}

/** Si dos datos dicen lo mismo, sin mirar el orden de sus campos. */
export function iguales(a: object, b: object): boolean {
  const claves = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const clave of claves) {
    const x = (a as Record<string, unknown>)[clave]
    const y = (b as Record<string, unknown>)[clave]
    if (x === y) continue
    if (typeof x !== 'object' || typeof y !== 'object' || !x || !y || !iguales(x, y)) return false
  }
  return true
}

/** Dónde queda registrado algo con esta fecha, y si para eso hay que tocar un mes cerrado. */
export type Lugar = { movida: Movida | null; fecha: Fecha; cerrado: Mes | null }

export function lugarDe(fecha: Fecha, datos: Datos, permitirCerrado = false): Lugar {
  const problema = problemaDeFecha(fecha)
  if (problema) throw new Aviso(problema)
  const movida = moverPorCierre(fecha, datos)
  if (movida) return { movida, fecha: movida.fecha, cerrado: null }
  const mes = mesDe(fecha)
  const cerrado = datos.cierres.some((c) => c.id === mes && c.real) ? mes : null
  if (cerrado && !permitirCerrado) {
    throw new Aviso(
      `${nombreMes(mes)} ya está cerrado. Elegí otra fecha, o marcá que querés registrarlo en ese mes.`,
    )
  }
  return { movida: null, fecha, cerrado }
}

/** `Se registra el 01/01: cerraste diciembre el 28/12` */
export const textoMovida = (m: Movida) =>
  `Se registra el ${ddmm(m.fecha)}: cerraste ${nombreCorto(m.mes)} el ${ddmm(m.cerradoEl)}`

const nuevoAjuste = (a: Omit<Ajuste, 'id' | 'mes'>): Cambio => {
  const id = nuevoId('a')
  return { en: 'ajustes', id, dato: { ...a, id, mes: mesDe(a.fecha) } }
}

export { nuevoAjuste }

/**
 * Al cerrar, lo que había de verdad ya incluía esta plata. Un ajuste contrario en el mismo mes y la
 * misma cuenta deja el cierre como estaba. Lo anterior al saldo inicial no cuenta: no hace falta.
 */
function compensar(datos: Datos, cerrado: Mes | null, fecha: Fecha, pagos: Pago[], que: string) {
  if (!cerrado || fecha < datos.config.fechaInicial) return []
  return pagos
    .filter((p) => Math.abs(p.monto) >= TOLERANCIA)
    .map((p) =>
      nuevoAjuste({
        fecha,
        monto: -p.monto,
        cuenta: p.cuenta,
        origen: 'compensa',
        nota: `Compensa ${que}, cargado después del cierre de ${nombreMes(cerrado)}`,
      }),
    )
}

const avisoDeLugar = (l: Lugar) =>
  l.movida ? ` · ${textoMovida(l.movida)}` : l.cerrado ? ` · en ${nombreMes(l.cerrado)}` : ''

/**
 * Cambia el total de algo que ya se cobró o se pagó en parte: se mueve solo el saldo. `null` si no
 * alcanza con eso, porque no queda saldo o ya entró más que el total nuevo.
 */
export function moverSaldo(datos: Datos, m: Movimiento, diferencia: number): Cambio[] | null {
  const grupo = datos.movimientos.filter((x) => raizDe(x) === raizDe(m))
  const saldo = grupo.find((x) => x.estado === 'Pendiente' && !x.montoAMano)
  if (!saldo || saldo.monto + diferencia <= -TOLERANCIA) return null
  const monto = saldo.monto + diferencia
  if (monto >= TOLERANCIA) return [{ en: 'movimientos', id: saldo.id, dato: { ...saldo, monto } }]
  const [solo, ...otros] = grupo.filter((x) => x !== saldo)
  return [
    { en: 'movimientos', id: saldo.id, dato: null },
    ...(solo && !otros.length
      ? [{ en: 'movimientos' as const, id: solo.id, dato: { ...solo, parteDe: '' } }]
      : []),
  ]
}

// Cobrar ----------------------------------------------------------------------------------------

export type PedidoCobro = {
  persona: string
  /** Lo que se eligió, o `null` para repartir un monto de lo más viejo a lo más nuevo. */
  ids: string[] | null
  banco: number
  efectivo: number
  fecha: Fecha
  /** Lo que Tomás le debe a esa persona y se descuenta de este cobro. */
  descuentos: string[]
  sobranteAAjuste?: boolean
  permitirCerrado?: boolean
}

export type Deuda = { ahora: number; despues: number; meses: Mes[] }

/** Lo que una persona queda debiendo: lo de hasta este mes, y aparte lo que sigue. */
function loQueQueda(pendientes: Movimiento[], faltan: Map<string, number>, mesHoy: Mes): Deuda {
  const deuda: Deuda = { ahora: 0, despues: 0, meses: [] }
  for (const m of pendientes) {
    const empezado = faltan.get(m.id)
    const queda = empezado ?? falta(m)
    if (queda < TOLERANCIA) continue
    if (empezado !== undefined || m.periodo <= mesHoy) deuda.ahora += queda
    else {
      deuda.despues += queda
      if (!deuda.meses.includes(m.periodo)) deuda.meses.push(m.periodo)
    }
  }
  return deuda
}

/** `queda debiendo $90.000 (y $285.000 de enero)` */
export function textoDeuda({ ahora, despues, meses }: Deuda): string {
  if (!ahora) return ''
  const cuales = meses.length === 1 ? nombreCorto(meses[0] ?? '') : 'los meses que siguen'
  return `queda debiendo ${plataEntera(ahora)}${despues ? ` (y ${plataEntera(despues)} de ${cuales})` : ''}`
}

export type PlanCobro = Plan & {
  entro: number
  descontado: number
  /** Sin que entre plata, si Tomás debe más de lo que le deben: lo que le sigue debiendo. */
  leDebe: number
  /** Entró más de lo que se cobra. */
  sobra: number
  deuda: Deuda
  lugar: Lugar
}

/** Lo que esa persona tiene pendiente, de lo más viejo a lo más nuevo. */
export const pendientesDe = (datos: Datos, persona: string) =>
  datos.movimientos
    .filter((m) => m.tipo === 'Ingreso' && m.persona === persona && falta(m) > 0)
    .sort(viejoANuevo)

/** Lo que Tomás le debe a esa persona. */
export const aDescontar = (datos: Datos, persona: string) =>
  datos.movimientos
    .filter((m) => m.tipo === 'Gasto' && persona !== '' && m.persona === persona && falta(m) > 0)
    .sort(viejoANuevo)

export function cobrar(datos: Datos, pedido: PedidoCobro, hoy: Fecha): PlanCobro {
  const { persona, banco, efectivo, ids } = pedido
  const lugar = lugarDe(pedido.fecha, datos, pedido.permitirCerrado)
  if (banco < 0 || efectivo < 0) throw new Aviso('Los montos no pueden ser negativos.')
  const pendientes = pendientesDe(datos, persona)
  if (!pendientes.length) throw new Aviso(`${persona} no tiene nada pendiente.`)
  const descuentos = aDescontar(datos, persona).filter((m) => pedido.descuentos.includes(m.id))
  if (descuentos.length !== new Set(pedido.descuentos).size) throw new Aviso(CAMBIO)
  const elegidos = ids ? pendientes.filter((m) => ids.includes(m.id)) : pendientes
  if (ids && elegidos.length !== new Set(ids).size) throw new Aviso(CAMBIO)
  if (!elegidos.length) throw new Aviso('Elegí qué te pagó.')
  if (banco + efectivo <= 0 && !descuentos.length) throw new Aviso('Falta cuánto entró.')

  const elegido = sumar(elegidos, falta)
  const aFavor = sumar(descuentos, falta)
  // Sin plata de por medio se compensa hasta donde alcanza la deuda: lo demás se lo sigue debiendo.
  const descontado = banco + efectivo > 0 ? aFavor : Math.min(aFavor, elegido)
  const leDebe = aFavor - descontado
  const disponible = banco + efectivo + descontado
  if (ids && elegido - disponible >= TOLERANCIA) {
    throw new Aviso(`Faltan ${plataEntera(elegido - disponible)} para lo que elegiste.`)
  }
  const sobra = Math.max(0, disponible - elegido)
  if (sobra >= TOLERANCIA && !pedido.sobranteAAjuste) {
    throw new Aviso(`Sobran ${plataEntera(sobra)}.`)
  }

  // El descuento sale de la cuenta por la que entró la plata. Si no entró, da igual: suma y resta lo
  // mismo en la misma.
  const cuentaDescuento: CuentaReal = banco === 0 && efectivo > 0 ? 'Efectivo' : 'Banco'
  const cajas = [
    { cuenta: 'Banco' as const, resto: banco + (cuentaDescuento === 'Banco' ? descontado : 0) },
    {
      cuenta: 'Efectivo' as const,
      resto: efectivo + (cuentaDescuento === 'Efectivo' ? descontado : 0),
    },
  ].filter((c) => c.resto > 0)

  const filas = new Filas(datos.movimientos)
  const faltan = new Map<string, number>()
  for (const m of elegidos) {
    let queda = falta(m)
    const pagos: Pago[] = []
    while (queda >= TOLERANCIA && cajas[0]) {
      const toma = Math.min(queda, cajas[0].resto)
      pagos.push({ cuenta: cajas[0].cuenta, monto: toma })
      queda -= toma
      cajas[0].resto -= toma
      if (cajas[0].resto < TOLERANCIA) cajas.shift()
    }
    if (!pagos.length) continue
    faltan.set(m.id, queda >= TOLERANCIA ? queda : 0)
    filas.realizar(filas.buscar(m.id) as Movimiento, pagos, queda, lugar.movida, lugar.fecha)
  }
  let porDescontar = descontado
  for (const m of descuentos) {
    const monto = Math.min(falta(m), porDescontar)
    if (monto < TOLERANCIA) continue
    porDescontar -= monto
    const pago = { cuenta: cuentaDescuento, monto }
    const fila = filas.buscar(m.id) as Movimiento
    filas.realizar(fila, [pago], falta(m) - monto, lugar.movida, lugar.fecha)
  }
  filas.juntar()

  const deuda = loQueQueda(pendientes, faltan, mesDe(hoy))
  const cambios = [
    ...filas.cambios(),
    ...cajas
      // Lo anterior al saldo inicial no cuenta en la caja: su sobrante tampoco.
      .filter((c) => c.resto >= TOLERANCIA && lugar.fecha >= datos.config.fechaInicial)
      .map((c) =>
        nuevoAjuste({
          fecha: lugar.fecha,
          monto: c.resto,
          cuenta: c.cuenta,
          origen: 'sobrante',
          nota: `Sobró en el cobro a ${persona} del ${fechaLarga(pedido.fecha)}`,
          ...(lugar.movida && { diaReal: lugar.movida.real }),
        }),
      ),
    ...compensar(
      datos,
      lugar.cerrado,
      lugar.fecha,
      [
        { cuenta: 'Banco', monto: banco },
        { cuenta: 'Efectivo', monto: efectivo },
      ],
      `el cobro a ${persona}`,
    ),
  ]
  const partes = [
    ...(banco + efectivo > 0
      ? [
          `Cobraste ${plataEntera(banco + efectivo)} a ${persona}`,
          descontado ? `descontaste ${plataEntera(descontado)}` : '',
        ]
      : [`Compensaste ${plataEntera(descontado)} con ${persona}`]),
    textoDeuda(deuda),
    leDebe >= TOLERANCIA ? `le seguís debiendo ${plataEntera(leDebe)}` : '',
    sobra >= TOLERANCIA && lugar.fecha >= datos.config.fechaInicial
      ? `${plataEntera(sobra)} a ajuste`
      : '',
  ].filter(Boolean)
  return {
    cambios,
    mensaje: partes.join(' · ') + avisoDeLugar(lugar),
    entro: banco + efectivo,
    descontado,
    leDebe,
    sobra,
    deuda,
    lugar,
  }
}

const CAMBIO = 'Esto cambió mientras lo mirabas. Revisalo y probá de nuevo.'

// Pagar -----------------------------------------------------------------------------------------

export type PedidoPago = {
  /** Con otro monto si se pagó con recargo. */
  items: { id: string; monto?: number }[]
  cuenta: CuentaReal
  fecha: Fecha
  permitirCerrado?: boolean
}

export function pagar(datos: Datos, pedido: PedidoPago): Plan & { total: number; lugar: Lugar } {
  const lugar = lugarDe(pedido.fecha, datos, pedido.permitirCerrado)
  if (!pedido.items.length) throw new Aviso('Elegí qué pagaste.')
  const filas = new Filas(datos.movimientos)
  let pagado = 0
  for (const item of pedido.items) {
    const m = filas.buscar(item.id)
    if (m?.tipo !== 'Gasto' || m.estado !== 'Pendiente') throw new Aviso(CAMBIO)
    const monto = item.monto ?? m.monto
    if (!(monto > 0)) throw new Aviso(`Falta el monto de ${m.concepto}.`)
    pagado += monto
    filas.realizar(m, [{ cuenta: pedido.cuenta, monto }], 0, lugar.movida, lugar.fecha)
  }
  filas.juntar()
  const uno =
    pedido.items.length === 1 && datos.movimientos.find((m) => m.id === pedido.items[0]?.id)
  const que = uno ? uno.concepto : `${pedido.items.length} boletas y gastos`
  return {
    cambios: [
      ...filas.cambios(),
      ...compensar(
        datos,
        lugar.cerrado,
        lugar.fecha,
        [{ cuenta: pedido.cuenta, monto: -pagado }],
        `el pago de ${plataEntera(pagado)}`,
      ),
    ],
    mensaje: `Pagaste ${que} · ${plataEntera(pagado)}${avisoDeLugar(lugar)}`,
    total: pagado,
    lugar,
  }
}

// Gasto e ingreso nuevo -------------------------------------------------------------------------

export type PedidoNuevo = {
  tipo: Tipo
  monto: number
  concepto: string
  categoria: string
  unidad: string
  cuenta: CuentaReal
  fecha: Fecha
  permitirCerrado?: boolean
}

export function cargar(
  datos: Datos,
  pedido: PedidoNuevo,
  ahora = Date.now(),
): Plan & { lugar: Lugar } {
  const { tipo, monto, categoria, unidad, cuenta } = pedido
  const concepto = limpio(pedido.concepto)
  if (!(monto > 0)) throw new Aviso('Falta el monto.')
  if (!concepto) throw new Aviso('Falta qué fue.')
  if (!categoria) throw new Aviso('Falta la categoría.')
  if (!unidad) throw new Aviso('Falta la unidad.')
  const lugar = lugarDe(pedido.fecha, datos, pedido.permitirCerrado)
  const id = nuevoId('m')
  const signo = tipo === 'Ingreso' ? 1 : -1
  const nuevo: Movimiento = {
    id,
    orden: ahora,
    fecha: lugar.fecha,
    // El mes del día real, aunque se registre en el siguiente.
    periodo: mesDe(pedido.fecha),
    unidad,
    persona: '',
    categoria,
    concepto,
    tipo,
    monto,
    estado: tipo === 'Ingreso' ? 'Cobrado' : 'Pagado',
    cuenta,
    notas: '',
    parteDe: '',
    ...(lugar.movida && { diaReal: lugar.movida.real }),
  }
  return {
    cambios: [
      { en: 'movimientos', id, dato: nuevo },
      ...compensar(
        datos,
        lugar.cerrado,
        lugar.fecha,
        [{ cuenta, monto: signo * monto }],
        `${tipo === 'Ingreso' ? 'el ingreso' : 'el gasto'} "${concepto}"`,
      ),
    ],
    mensaje: `${concepto} · ${plataEntera(monto)}${avisoDeLugar(lugar)}`,
    lugar,
  }
}

// Corregir --------------------------------------------------------------------------------------

export type Correccion = Partial<
  Pick<
    Movimiento,
    | 'monto'
    | 'periodo'
    | 'fecha'
    | 'unidad'
    | 'persona'
    | 'categoria'
    | 'concepto'
    | 'estado'
    | 'notas'
  >
> & {
  cuenta?: Cuenta
  /** Si se baja un cobro porque pagaron de menos: lo que falta queda pendiente. */
  dejarSaldo?: boolean
}

/**
 * Cuánto quedaría debiendo si ese cobro en realidad fue por menos. Con un saldo ya pendiente da 0: la
 * diferencia pasa sola a ese saldo.
 */
export function faltaCobrar(datos: Datos, m: Movimiento, monto: number): number {
  if (m.tipo !== 'Ingreso' || !hecho(m) || !m.persona || !(monto > 0)) return 0
  const conSaldo = datos.movimientos.some(
    (x) => x.estado === 'Pendiente' && raizDe(x) === raizDe(m),
  )
  const queda = m.monto - monto
  return conSaldo || queda < TOLERANCIA ? 0 : queda
}

export type PlanCorreccion = Plan & { cerrados: Mes[]; movida: Movida | null }

/** Cuánto vale ahora aquello de lo que sale el monto. */
export function valorDelVinculo(datos: Datos, m: Movimiento): number | null {
  const { vinculo } = m
  if (!vinculo || m.montoAMano) return null
  if (vinculo.de === 'contrato') {
    const monto = montoDelMes(datos, vinculo.id, m.periodo)
    return monto === null ? null : alquilerDe(monto, vinculo.mitad)
  }
  const boleta = datos.boletas.find((b) => b.id === vinculo.id)
  if (!boleta?.reparto) return null
  if (vinculo.parte === 'gasto') return boleta.reparto.gasto
  const partes = partesDelDepto(boleta, vinculo.parte, boleta.reparto, datos)
  return partes.find((p) => p.inquilino === m.persona && !p.estimado)?.monto ?? null
}

/**
 * Corrige un movimiento. Dice qué meses cerrados toca, sin frenar: la pantalla pide confirmarlo antes
 * de guardar.
 */
export function corregir(
  datos: Datos,
  id: string,
  { dejarSaldo, ...correccion }: Correccion,
  permitirCerrado = false,
): PlanCorreccion {
  const antes = datos.movimientos.find((m) => m.id === id)
  if (!antes) throw new Aviso('Ese movimiento ya no está.')
  const filas = new Filas(datos.movimientos)
  const m = filas.buscar(id) as Movimiento
  Object.assign(m, correccion)
  m.concepto = limpio(m.concepto)
  m.persona = limpio(m.persona)
  m.notas = m.notas.trim()
  if (!(m.monto >= 0)) throw new Aviso('Falta el monto.')
  if (!m.concepto) throw new Aviso('Falta qué fue.')
  const problema = problemaDeFecha(m.fecha)
  if (problema) throw new Aviso(problema)

  const queda = hecho(m)
  const cambiaMonto = correccion.monto !== undefined && correccion.monto !== antes.monto
  let movida: Movida | null = null
  if (queda) {
    if (!(m.monto > 0)) {
      throw new Aviso(`Un movimiento ${m.estado.toLowerCase()} no puede quedar en $0: anulalo.`)
    }
    if (!m.cuenta) throw new Aviso('Falta si fue por banco o en efectivo.')
    if (!hecho(antes)) m.vencia ??= antes.fecha
    if (m.cuenta !== 'Mixto') delete m.efectivoMixto
    if (!hecho(antes) || antes.fecha !== m.fecha) {
      delete m.diaReal
      movida = moverPorCierre(m.fecha, datos)
      if (movida) Object.assign(m, { fecha: movida.fecha, diaReal: movida.real })
    }
  } else {
    m.cuenta = ''
    delete m.efectivoMixto
    delete m.diaReal
    if (m.estado === 'Pendiente' && hecho(antes)) {
      // Vuelve a su vencimiento y, si salía de un contrato o una boleta, a lo que vale ahora. Una
      // parte de un pago partido conserva su monto: si no, la deuda se contaría dos veces.
      if (correccion.fecha === undefined || correccion.fecha === antes.fecha) {
        m.fecha = m.vencia ?? m.fecha
      }
      if (!m.parteDe && !cambiaMonto) m.monto = valorDelVinculo(datos, m) ?? m.monto
      delete m.vencia
    }
    // Un monto escrito a mano reemplaza al del contrato o la boleta. También el de un saldo.
    if (cambiaMonto && (m.vinculo || m.parteDe)) m.montoAMano = true
  }
  if (m.cuenta === 'Mixto' && (antes.cuenta !== 'Mixto' || cambiaMonto)) {
    throw new Aviso('Se pagó parte por banco y parte en efectivo: elegí una de las dos cuentas.')
  }

  const { ajustes, cerrados } = efectoEnCerrados(datos, antes, m, permitirCerrado)
  const faltan = dejarSaldo && queda ? faltaCobrar(datos, antes, m.monto) : 0
  let delSaldo =
    m.parteDe && queda && hecho(antes) && cambiaMonto
      ? filas.llevarAlSaldo(m, antes.monto - m.monto)
      : ''
  if (faltan) {
    filas.dejarSaldo(m, faltan, antes.vencia ?? antes.fecha)
    delSaldo = ` · quedan ${plataEntera(faltan)} pendientes`
  }
  if (m.parteDe && queda) {
    filas.marcarParte(m.parteDe)
    filas.juntar()
  }
  const cambios = [...filas.cambios(), ...ajustes]
  if (!cambios.length) throw new Aviso('No cambiaste nada.')
  return {
    cambios,
    cerrados,
    movida,
    mensaje: `${sinSaldo(m.concepto)}: guardado${delSaldo}${movida ? ` · ${textoMovida(movida)}` : ''}`,
  }
}

/** Qué meses cerrados cambia una corrección, con el ajuste que deja cada cierre como estaba. */
function efectoEnCerrados(
  datos: Datos,
  antes: Movimiento,
  despues: Movimiento,
  permitido: boolean,
) {
  type Efecto = { mes: Mes; cuenta: CuentaReal; monto: number; caja: number; fecha: Fecha }
  const efectos = new Map<string, Efecto>()
  const inicio = datos.config.fechaInicial
  const contar = (m: Movimiento, signo: number) => {
    if (!hecho(m)) return
    const { banco, efectivo } = porCuenta(m)
    const sentido = signo * (m.tipo === 'Ingreso' ? 1 : -1)
    for (const [cuenta, monto] of [
      ['Banco', banco],
      ['Efectivo', efectivo],
    ] as const) {
      if (!monto) continue
      const mes = mesDe(m.fecha)
      const clave = `${mes}|${cuenta}`
      const e = efectos.get(clave) ?? { mes, cuenta, monto: 0, caja: 0, fecha: '' }
      e.monto += sentido * monto
      // Lo anterior al saldo inicial no entra en ninguna cuenta.
      if (m.fecha >= inicio) {
        e.caja += sentido * monto
        e.fecha ||= m.fecha
      }
      efectos.set(clave, e)
    }
  }
  contar(despues, 1)
  contar(antes, -1)

  const cerrados: Mes[] = []
  const ajustes: Cambio[] = []
  for (const e of efectos.values()) {
    if (Math.abs(e.monto) < TOLERANCIA && Math.abs(e.caja) < TOLERANCIA) continue
    if (!datos.cierres.some((c) => c.id === e.mes && c.real)) continue
    if (!cerrados.includes(e.mes)) cerrados.push(e.mes)
    if (!e.fecha || !permitido) continue
    const pago = [{ cuenta: e.cuenta, monto: e.caja }]
    ajustes.push(...compensar(datos, e.mes, e.fecha, pago, `el cambio en "${despues.concepto}"`))
  }
  return { cerrados, ajustes }
}
