import { moverSaldo } from './cobros.ts'
import { estaCerrado } from './cuentas.ts'
import {
  ddmm,
  diaDelMes,
  diaNum,
  diasEntre,
  type Fecha,
  fechaLarga,
  type Mes,
  mayuscula,
  mesDe,
  nombreCorto,
  nombreMes,
  problemaDeFecha,
  sumarDias,
} from './fechas.ts'
import { nuevoId } from './ids.ts'
import { plata, plataEntera, redondearArriba, TOLERANCIA } from './plata.ts'
import { type RepartoGas, repartirGas, valorDeRegla } from './reparto.ts'
import {
  Aviso,
  type Boleta,
  CASA,
  type Cambio,
  type Contrato,
  type Datos,
  DEPTOS,
  hecho,
  type Movimiento,
  type Plan,
  type Reparto,
  raizDe,
  sumar,
} from './tipos.ts'

/** Una boleta con todo lo que hace falta para repartirla. */
export type BoletaCompleta = Boleta & { desde: Fecha; hasta: Fecha; vto1: Fecha }
export const estaCompleta = (b: Boleta): b is BoletaCompleta =>
  !b.faltaPdf && b.vto1 !== '' && b.monto1 > 0 && b.desde !== '' && b.hasta !== ''

/** Sin él, el link lleva al sitio del proveedor, para bajarlo. */
export const tienePdf = (b: Boleta) => Boolean(b.link) && !b.sinPdf && !b.faltaPdf

/** El script dejó anotado algo que hay que mirar. */
export const tieneOjo = (b: Pick<Boleta, 'notas'>) => b.notas.includes('OJO')

// Quién vivía en cada período --------------------------------------------------------------------

/**
 * El último día que no cuenta. En luz y gas es el de la lectura anterior; el agua va del 1 al último
 * día del bimestre, y ahí el 1 sí es de consumo.
 */
const antesDelPeriodo = (b: Pick<BoletaCompleta, 'desde' | 'servicio'>) =>
  diaNum(b.desde) - (b.servicio === 'Agua' ? 1 : 0)

/**
 * Los días del período en que valía un contrato, contando el de entrada y el de salida. El día en que
 * uno se va y otro entra lo paga solo el que entra.
 */
function diasDeContrato(c: Contrato, b: BoletaCompleta, contratos: Contrato[]): number {
  const relevo = contratos.some(
    (otro) => otro.id !== c.id && otro.unidad === c.unidad && c.salida && otro.entrada === c.salida,
  )
  const salida = c.salida ? diaNum(c.salida) - (relevo ? 1 : 0) : Number.POSITIVE_INFINITY
  const entrada = c.entrada ? diaNum(c.entrada) : Number.NEGATIVE_INFINITY
  const desde = Math.max(entrada, antesDelPeriodo(b) + 1)
  const hasta = Math.min(salida, diaNum(b.hasta))
  return Math.max(0, hasta - desde + 1)
}

const diasDelPeriodo = (b: BoletaCompleta) => diaNum(b.hasta) - antesDelPeriodo(b)

/** Cuántos días del período hubo alguien con contrato en esa unidad. */
export function diasConContrato(unidad: string, b: BoletaCompleta, contratos: Contrato[]) {
  const suyos = contratos.filter((c) => c.unidad === unidad)
  return Math.min(
    sumar(suyos, (c) => diasDeContrato(c, b, contratos)),
    diasDelPeriodo(b),
  )
}

export type ParteInquilino = {
  inquilino: string
  dias: number
  monto: number
  /** Ya lo pagó como estimado al irse: lo pone la casa. */
  estimado?: boolean
}

/** Si se quedó después de su liquidación de salida, el estimado cubre solo hasta ese día. */
function partirPorLiquidacion(c: Contrato): Contrato[] {
  const { liquidada, ...resto } = c
  if (!liquidada || (c.salida && c.salida <= liquidada)) return [c]
  return [
    { ...c, salida: liquidada },
    { ...resto, id: `${c.id}+`, entrada: sumarDias(liquidada, 1) },
  ]
}

/**
 * Si en el período cambió el inquilino, cada uno paga sus días. Las partes se redondean hacia arriba y
 * el último en entrar se lleva lo que queda, así el total del depto no cambia.
 */
export function repartirEntreInquilinos(
  unidad: string,
  b: BoletaCompleta,
  contratos: Contrato[],
  total: number,
  redondeo: number,
): ParteInquilino[] {
  type Uno = { inquilino: string; dias: number; entrada: string; estimado: boolean }
  const porNombre = new Map<string, Uno>()
  const tramos = contratos.flatMap(partirPorLiquidacion)
  for (const c of tramos) {
    const dias = c.unidad === unidad ? diasDeContrato(c, b, tramos) : 0
    if (!dias) continue
    const { inquilino, entrada } = c
    const estimado = Boolean(c.liquidada)
    const clave = `${estimado}/${inquilino}`
    const uno = porNombre.get(clave) ?? { inquilino, dias: 0, entrada, estimado }
    uno.dias += dias
    if (c.entrada < uno.entrada) uno.entrada = c.entrada
    porNombre.set(clave, uno)
  }
  const lista = [...porNombre.values()].sort((x, y) => x.entrada.localeCompare(y.entrada))
  const dias = sumar(lista, (x) => x.dias)
  let queda = total
  return lista
    .map(({ inquilino, dias: suyos, estimado }, i) => {
      const esUltimo = i === lista.length - 1
      const monto = esUltimo
        ? queda
        : Math.min(queda, redondearArriba((total * suyos) / dias, redondeo))
      queda -= monto
      return { inquilino, dias: suyos, monto, ...(estimado && { estimado }) }
    })
    .filter((x) => x.monto >= TOLERANCIA)
}

/** Lo que paga cada inquilino de un depto en una boleta ya repartida. */
export function partesDelDepto(
  b: Boleta,
  unidad: string,
  reparto: Reparto,
  datos: Datos,
): ParteInquilino[] {
  const monto = reparto.cobrar[unidad] ?? 0
  if (!monto || !b.desde || !b.hasta || !b.vto1) return []
  const completa = b as BoletaCompleta
  const { contratos, config } = datos
  // Lo que se cargó antes de que se fuera se le cobró aparte: no entró en el estimado.
  const conEstimado = b.estado !== 'cargada' || reparto.estimado?.[unidad]
  const suyos = conEstimado ? contratos : contratos.map(({ liquidada: _, ...c }) => c)
  return repartirEntreInquilinos(unidad, completa, suyos, monto, config.redondeo)
}

// Cómo se reparte --------------------------------------------------------------------------------

export type Previa = {
  reparto: Reparto
  gas?: RepartoGas
  partes: Record<string, ParteInquilino[]>
  dias: number
  avisos: string[]
  /** Con esto no se puede aceptar. */
  bloqueos: string[]
  /** Se puede aceptar solo si se confirma que es a propósito. */
  confirmar: string[]
}

const enDias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`

/** Con `solo`, en el gas cambia lo de ese depto y los demás siguen pagando lo mismo. */
function calcular(
  b: BoletaCompleta,
  datos: Datos,
  pctManual?: Record<string, number>,
  solo?: string,
) {
  const { redondeo } = datos.config
  // Se registra por el 2do vencimiento, para tener margen.
  const gasto = redondearArriba(b.monto2 > 0 ? b.monto2 : b.monto1, redondeo)
  const cobrar: Record<string, number> = {}
  let gas: RepartoGas | undefined
  let metodo: Reparto['metodo'] = 'porcentaje'
  const pct = b.reparto?.metodo === 'fijo' ? b.reparto.pct : undefined
  if (pct) {
    metodo = 'fijo'
    for (const [unidad, parte] of Object.entries(pct)) {
      if (parte > 0) cobrar[unidad] = redondearArriba(b.monto1 * parte, redondeo)
    }
  } else if (b.servicio === 'Gas') {
    metodo = 'puntos'
    gas = repartirGas({
      desde: b.desde,
      hasta: b.hasta,
      total: b.monto1,
      fijo: b.fijo,
      reglas: datos.reglas,
      ocupacion: datos.ocupacion,
      redondeo,
      ...(pctManual && { pctManual }),
    })
    for (const unidad of DEPTOS) {
      let monto = gas.unidades[unidad]?.monto ?? 0
      if (solo && unidad !== solo) monto = b.reparto?.cobrar[unidad] ?? 0
      else if (solo && !diasConContrato(unidad, b, datos.contratos)) monto = 0
      if (monto > 0) cobrar[unidad] = monto
    }
  } else {
    for (const unidad of DEPTOS) {
      const parte =
        b.servicio === 'Luz'
          ? Number(b.medidorDe === unidad)
          : b.servicio === 'Agua'
            ? valorDeRegla(datos.reglas, 'Agua', unidad, '% por depto ocupado', b.desde)
            : 0
      const dias = parte ? diasConContrato(unidad, b, datos.contratos) : 0
      if (dias) {
        cobrar[unidad] = redondearArriba((b.monto1 * dias * parte) / diasDelPeriodo(b), redondeo)
      }
    }
  }
  const reparto: Reparto = {
    gasto,
    cobrar,
    casa: gasto - sumar(Object.values(cobrar), (x) => x),
    metodo,
    ...(pct && { pct }),
    ...(pctManual && gas && { pctManual }),
    ...(b.reparto?.estimado && { estimado: b.reparto.estimado }),
  }
  const estimado: Record<string, number> = {}
  for (const unidad of Object.keys(cobrar)) {
    const suyo = sumar(partesDelDepto(b, unidad, reparto, datos), (p) => (p.estimado ? p.monto : 0))
    if (suyo) estimado[unidad] = suyo
  }
  delete reparto.estimado
  if (Object.keys(estimado).length) {
    reparto.estimado = estimado
    reparto.casa += sumar(Object.values(estimado), (x) => x)
  }
  return { reparto, gas }
}

/** Calcula el reparto y todo lo que hay que mirar antes de aceptar, sin guardar nada. */
export function previa(
  b: BoletaCompleta,
  datos: Datos,
  pctManual?: Record<string, number>,
): Previa {
  const avisos: string[] = []
  const bloqueos: string[] = []
  const confirmar: string[] = []
  if (diasEntre(b.desde, b.hasta) <= 0) throw new Aviso('El consumo termina antes de empezar.')
  if (Object.values(pctManual ?? {}).some((p) => !(p >= 0 && p <= 100))) {
    throw new Aviso('Los porcentajes van de 0 a 100.')
  }
  const { reparto, gas } = calcular(b, datos, pctManual)
  // Lo que el script encontró raro al leerla: no se acepta sin haberlo visto.
  if (tieneOjo(b)) confirmar.push(`${b.notas.replace(/\.$/, '')}.`)

  if (gas) {
    if (!b.fijo) avisos.push('Falta el cargo fijo: se repartió todo como consumo.')
    if ((gas.unidades[CASA]?.consumo ?? 0) < -TOLERANCIA) {
      throw new Aviso('Los porcentajes de los deptos suman más de 100.')
    }
    for (const unidad of gas.sinOcupacion) {
      avisos.push(`No está cargado quién había en ${unidad}: se tomó como vacía.`)
    }
    for (const unidad of DEPTOS) {
      const conGente = gas.unidades[unidad]?.diasOcupado ?? 0
      const conContrato = diasConContrato(unidad, b, datos.contratos)
      if (conGente === conContrato) continue
      const texto = `${unidad}: hubo gente ${enDias(conGente)} y contrato ${enDias(conContrato)}.`
      if (conGente < conContrato) {
        confirmar.push(`${texto} Se le cobra gas solo por los días con gente.`)
      } else avisos.push(`${texto} Revisá la ocupación y el contrato.`)
    }
  }
  if (reparto.casa < -TOLERANCIA) {
    avisos.push(`Los deptos pagan ${plataEntera(-reparto.casa)} más que la boleta. Revisala.`)
  }

  const partes: Previa['partes'] = {}
  for (const [unidad, monto] of Object.entries(reparto.cobrar)) {
    const suyas = partesDelDepto(b, unidad, reparto, datos)
    partes[unidad] = suyas
    for (const p of suyas) {
      if (p.estimado) {
        avisos.push(
          `${p.inquilino} ya pagó un estimado al irse: sus ${plataEntera(p.monto)} los pone la casa.`,
        )
      }
    }
    if (!suyas.length) {
      bloqueos.push(
        `${unidad} paga ${plataEntera(monto)}, pero no tuvo contrato entre el ${ddmm(b.desde)} y el ${ddmm(b.hasta)}. Cargá el contrato o corregí la ocupación.`,
      )
    }
  }

  const otras = datos.boletas.filter((o) => o.id !== b.id && o.estado === 'cargada')
  const delMes = otras.filter(
    (o) => mismoMedidor(o, b) && o.vto1 && mesDe(o.vto1) === mesDe(b.vto1),
  )
  if (delMes.some((o) => Math.abs(o.monto1 - b.monto1) < 100)) {
    bloqueos.push('Ya está cargada: hay otra igual, del mismo mes y monto.')
  } else if (delMes.length) {
    avisos.push(`Ya hay otra de ${nombreBoleta(b)} en ${nombreMes(mesDe(b.vto1))}. ¿Es la misma?`)
  }
  const anterior = otras
    .filter((o) => mismoMedidor(o, b) && o.vto1 && o.vto1 < b.vto1)
    .sort((x, y) => y.vto1.localeCompare(x.vto1))[0]
  const subio = subeLaLuz(b, datos.boletas)
  if (anterior && (b.monto1 > anterior.monto1 * 3 || b.monto1 * 3 < anterior.monto1)) {
    const cuanto = b.monto1 > anterior.monto1 ? 'mucho más' : 'mucho menos'
    avisos.push(`Es ${cuanto} que la anterior (${plataEntera(anterior.monto1)}). Revisá el monto.`)
  } else if (subio) avisos.push(`${subio}.`)
  return {
    reparto,
    partes,
    dias: diasDelPeriodo(b),
    avisos,
    bloqueos,
    confirmar,
    ...(gas && { gas }),
  }
}

const SUBA_DE_LUZ = 1.5

/** `Luz casa subió 62% contra la anterior`, si subió más de la mitad. El gas no: cambia con el frío. */
export function subeLaLuz(b: Boleta, boletas: Boleta[]): string {
  if (b.servicio !== 'Luz' || !b.desde) return ''
  const anterior = boletas
    .filter((o) => o.estado === 'cargada' && mismoMedidor(o, b) && o.desde && o.desde < b.desde)
    .sort((x, y) => y.desde.localeCompare(x.desde))[0]
  if (!anterior || b.monto1 < anterior.monto1 * SUBA_DE_LUZ) return ''
  return `${nombreBoleta(b)} subió ${Math.round((b.monto1 / anterior.monto1 - 1) * 100)}% contra la anterior`
}

export const mismoMedidor = (
  a: Pick<Boleta, 'servicio' | 'medidorDe'>,
  b: Pick<Boleta, 'servicio' | 'medidorDe'>,
) => a.servicio === b.servicio && a.medidorDe === b.medidorDe

/** `Luz casa`, `Luz depto 1`, `Gas` */
export const nombreBoleta = (b: Pick<Boleta, 'servicio' | 'medidorDe'>) =>
  b.servicio === 'Luz'
    ? `Luz ${b.medidorDe === CASA ? 'casa' : b.medidorDe.toLowerCase()}`
    : b.servicio

const numeroDeCuota = (b: Boleta) => /\d+/.exec(b.cuota)?.[0] ?? ''

/** Cómo se llama cada cosa en Movimientos. Lo del inquilino dice el consumo y la cuota. */
export function conceptos(b: BoletaCompleta) {
  const cuota = numeroDeCuota(b)
  const mes = nombreCorto(mesDe(b.vto1))
  const detalle = [
    b.periodoEstimado ? '' : `cons. ${ddmm(b.desde)}–${ddmm(b.hasta)}`,
    cuota ? `${b.servicio === 'Gas' ? 'liq.' : 'cuota'} ${cuota}` : '',
  ].filter(Boolean)
  const deCuota = cuota ? ` (${b.servicio === 'Gas' ? 'liquidación' : 'cuota'} ${cuota})` : ''
  return {
    gasto: b.servicio === 'Internet' ? `Internet ${mes}` : nombreBoleta(b) + deCuota,
    reintegro: `${b.servicio} ${mes}${detalle.length ? ` (${detalle.join(', ')})` : ''}`,
  }
}

// Lo que genera en Movimientos -------------------------------------------------------------------

type Deseado = Omit<Movimiento, 'id' | 'orden' | 'v'>
const parteDeBoleta = (m: Deseado) => (m.vinculo?.de === 'boleta' ? m.vinculo.parte : '')

/** El gasto y un reintegro por inquilino que paga. */
function movimientosDe(b: BoletaCompleta, reparto: Reparto, datos: Datos): Deseado[] {
  const nombres = conceptos(b)
  const periodo = mesDe(b.vto1)
  const luzDeDepto = b.servicio === 'Luz' && b.medidorDe !== CASA
  const comun = { periodo, estado: 'Pendiente', cuenta: '', notas: '', parteDe: '' } as const
  const gasto: Deseado = {
    ...comun,
    fecha: b.vto1,
    unidad: luzDeDepto ? b.medidorDe : CASA,
    persona: b.proveedor,
    categoria: luzDeDepto ? 'Luz deptos' : b.servicio,
    concepto: nombres.gasto,
    tipo: 'Gasto',
    monto: reparto.gasto,
    vinculo: { de: 'boleta', id: b.id, parte: 'gasto' },
  }
  const reintegros = Object.keys(reparto.cobrar).flatMap((unidad) => {
    const partes = partesDelDepto(b, unidad, reparto, datos)
    const aCobrar = partes.filter((p) => !p.estimado)
    return aCobrar.map(
      ({ inquilino, dias, monto }): Deseado => ({
        ...comun,
        // Los inquilinos pagan todo junto hasta el 10.
        fecha: diaDelMes(periodo, 10),
        unidad,
        persona: inquilino,
        categoria: 'Reintegro servicios',
        concepto:
          nombres.reintegro + (partes.length > 1 ? ` · ${dias} de ${diasDelPeriodo(b)} días` : ''),
        tipo: 'Ingreso',
        monto,
        vinculo: { de: 'boleta', id: b.id, parte: unidad },
      }),
    )
  })
  return [gasto, ...reintegros]
}

export const movimientosDeBoleta = (datos: Datos, id: string) =>
  datos.movimientos.filter((m) => m.vinculo?.de === 'boleta' && m.vinculo.id === id)

/**
 * Deja Movimientos como dice la boleta: crea lo que falta y corrige lo pendiente. Lo que ya se cobró,
 * se pagó o se anuló queda como está, y se cuenta en `intactos`. `va` elige qué movimientos mira.
 */
export function sincronizar(
  b: BoletaCompleta,
  reparto: Reparto,
  datos: Datos,
  ahora = Date.now(),
  va: (m: Deseado) => boolean = () => true,
) {
  const cambios: Cambio[] = []
  const intactos: Movimiento[] = []
  const quedan = new Set(movimientosDeBoleta(datos, b.id).filter(va))
  const deseados = movimientosDe(b, reparto, datos).filter(va)
  deseados.forEach((deseado, i) => {
    const parte = parteDeBoleta(deseado)
    const suyos = [...quedan].filter(
      (m) =>
        m.vinculo?.de === 'boleta' &&
        m.vinculo.parte === parte &&
        (parte === 'gasto' || m.persona === deseado.persona),
    )
    for (const m of suyos) quedan.delete(m)
    const actual = suyos[0]
    if (!actual) {
      const id = nuevoId('m')
      cambios.push({ en: 'movimientos', id, dato: { ...deseado, id, orden: ahora + i } })
      return
    }
    if (actual.parteDe) {
      const grupo = datos.movimientos.filter((m) => raizDe(m) === raizDe(actual))
      const total = sumar(grupo, (m) => (m.estado === 'Anulado' ? 0 : m.monto))
      if (total === deseado.monto) return
      const delSaldo = moverSaldo(datos, actual, deseado.monto - total)
      if (delSaldo) cambios.push(...delSaldo)
      else intactos.push(...grupo.filter(hecho))
      return
    }
    const igual =
      actual.monto === deseado.monto &&
      actual.concepto === deseado.concepto &&
      actual.periodo === deseado.periodo
    if (actual.estado !== 'Pendiente' || actual.montoAMano) {
      if (!igual && actual.estado !== 'Anulado') intactos.push(actual)
      return
    }
    if (igual && actual.fecha === deseado.fecha) return
    const { monto, concepto, periodo, fecha } = deseado
    const dato = { ...actual, monto, concepto, periodo, fecha }
    cambios.push({ en: 'movimientos', id: actual.id, dato })
  })
  // Lo que ya no corresponde: un depto que dejó de pagar, u otro inquilino.
  for (const m of quedan) {
    if (m.estado === 'Pendiente' && !m.parteDe) {
      cambios.push({ en: 'movimientos', id: m.id, dato: null })
    } else if (hecho(m) || m.parteDe) intactos.push(m)
  }
  return { cambios, intactos }
}

// Aceptar, descartar y corregir ------------------------------------------------------------------

/** Por qué una cuota no se puede cargar, o `''`. */
export function porQueNo(b: BoletaCompleta, datos: Datos): string {
  const mes = mesDe(b.vto1)
  if (b.vto1 < datos.config.fechaInicial) {
    return `venció antes del ${fechaLarga(datos.config.fechaInicial)}: ya está en el historial`
  }
  return estaCerrado(datos, mes) ? `cae en ${nombreMes(mes)}, que ya está cerrado` : ''
}

/** Las que después de cerrar ese mes ya no se van a poder aceptar. */
export const porRevisarDelMes = (datos: Datos, mes: Mes) =>
  datos.boletas.filter((b) => b.estado === 'porRevisar' && b.vto1 !== '' && mesDe(b.vto1) === mes)

export function aceptar(
  datos: Datos,
  ids: string[],
  opciones: { pctManual?: Record<string, Record<string, number>>; aunqueNoCoincida?: boolean } = {},
): Plan {
  const boletas = datos.boletas
    .filter((b) => ids.includes(b.id) && b.estado === 'porRevisar')
    .sort((x, y) => x.vto1.localeCompare(y.vto1))
  if (boletas.length !== ids.length) throw new Aviso('Esa boleta ya no está para revisar.')
  const cambios: Cambio[] = []
  const afuera: string[] = []
  let gasto = 0
  let cobros = 0
  boletas.forEach((b, i) => {
    if (!estaCompleta(b)) throw new Aviso('A la boleta le faltan datos: corregila antes.')
    const motivo = porQueNo(b, datos)
    if (motivo) {
      afuera.push(`la cuota del ${ddmm(b.vto1)} ${motivo}`)
      return
    }
    const p = previa(b, datos, opciones.pctManual?.[b.id])
    if (p.bloqueos[0]) throw new Aviso(p.bloqueos.join(' '))
    if (p.confirmar[0] && !opciones.aunqueNoCoincida) throw new Aviso(p.confirmar.join(' '))
    const dato: Boleta = { ...b, estado: 'cargada', reparto: p.reparto }
    const { cambios: movs } = sincronizar(b, p.reparto, datos, Date.now() + i * 10)
    cambios.push({ en: 'boletas', id: b.id, dato }, ...movs)
    gasto += p.reparto.gasto
    cobros += Object.keys(p.reparto.cobrar).length
  })
  const primera = boletas[0]
  if (!cambios.length || !primera) {
    throw new Aviso(`${mayuscula(afuera.join('; '))}. No hay nada para cargar.`)
  }
  return {
    cambios,
    mensaje: [
      `${nombreBoleta(primera)}: cargada`,
      `${plataEntera(gasto)} para pagar`,
      cobros ? 'y su parte para cobrar' : '',
      afuera.length ? `· quedó afuera ${afuera.join('; ')}` : '',
    ]
      .filter(Boolean)
      .join(' ')
      .replace('cargada ', 'cargada · '),
  }
}

export function descartar(datos: Datos, ids: string[]): Plan {
  const boletas = datos.boletas.filter((b) => ids.includes(b.id) && b.estado === 'porRevisar')
  if (!boletas[0]) throw new Aviso('Esa boleta ya no está para revisar.')
  return {
    cambios: boletas.map((b) => ({
      en: 'boletas',
      id: b.id,
      dato: { ...b, estado: 'descartada' },
    })),
    mensaje: `${nombreBoleta(boletas[0])}: descartada`,
  }
}

export type CamposBoleta = Pick<
  Boleta,
  'desde' | 'hasta' | 'consumo' | 'vto1' | 'monto1' | 'vto2' | 'monto2' | 'fijo'
>

const DIAS_MAXIMOS = 130

/** Qué hay que corregir en lo que se escribió, por campo. */
export function problemasDeBoleta(c: CamposBoleta, b: Boleta, inicio: Fecha) {
  const p: Partial<Record<keyof CamposBoleta, string>> = {}
  const fecha = (campo: 'desde' | 'hasta' | 'vto1') => {
    const problema = problemaDeFecha(c[campo])
    if (problema) p[campo] = problema
  }
  fecha('vto1')
  fecha('desde')
  fecha('hasta')
  if (!(c.monto1 > 0)) p.monto1 = 'Falta el monto.'
  if (!p.desde && !p.hasta) {
    const dias = diasEntre(c.desde, c.hasta)
    if (dias <= 0) p.hasta = 'Tiene que ser después del comienzo.'
    else if (dias > DIAS_MAXIMOS) p.hasta = `Son más de ${DIAS_MAXIMOS} días: revisá las fechas.`
  }
  if (!p.vto1 && c.vto1 < inicio) p.vto1 = `Venció antes del ${fechaLarga(inicio)}: ya está pagada.`
  if (c.vto2) {
    const problema = problemaDeFecha(c.vto2)
    if (problema) p.vto2 = problema
    else if (c.vto2 < c.vto1) p.vto2 = 'No puede ser antes del primero.'
    if (!(c.monto2 > 0)) p.monto2 = 'Falta el monto.'
  }
  if (c.monto2 > 0 && c.monto2 < c.monto1) p.monto2 = 'No puede ser menos que el primero.'
  if (b.servicio === 'Gas' && c.fijo >= c.monto1 && c.fijo > 0) {
    p.fijo = 'Tiene que ser menos que el total.'
  }
  return p
}

/** Corrige una boleta. Si ya estaba cargada, también lo que todavía no se pagó ni se cobró. */
export function corregirBoleta(
  datos: Datos,
  id: string,
  campos: CamposBoleta,
): Plan & { intactos: Movimiento[] } {
  const antes = datos.boletas.find((b) => b.id === id)
  if (!antes) throw new Aviso('Esa boleta ya no está.')
  const problema = Object.values(problemasDeBoleta(campos, antes, datos.config.fechaInicial))[0]
  if (problema) throw new Aviso(problema)
  const boleta: Boleta = { ...antes, ...campos }
  if (antes.faltaPdf) {
    delete boleta.faltaPdf
    boleta.sinPdf = true
  }
  if (campos.desde !== antes.desde || campos.hasta !== antes.hasta) delete boleta.periodoEstimado
  if (antes.estado !== 'cargada' || !estaCompleta(boleta)) {
    return {
      cambios: [{ en: 'boletas', id, dato: boleta }],
      mensaje: `${nombreBoleta(boleta)}: corregida`,
      intactos: [],
    }
  }
  const mes = mesDe(boleta.vto1)
  if (estaCerrado(datos, mes) || (antes.vto1 && estaCerrado(datos, mesDe(antes.vto1)))) {
    throw new Aviso('Esa boleta es de un mes cerrado.')
  }
  // Lo que no se podría aceptar tampoco se puede dejar así al corregir.
  const yaEstaba = estaCompleta(antes)
    ? previa(antes, datos, antes.reparto?.pctManual).bloqueos
    : []
  const bloqueo = previa(boleta, datos, antes.reparto?.pctManual).bloqueos.find(
    (x) => !yaEstaba.includes(x),
  )
  if (bloqueo) throw new Aviso(bloqueo)
  const { reparto, cambios, intactos } = recalcular(boleta, datos)
  return {
    cambios: [{ en: 'boletas', id, dato: { ...boleta, reparto } }, ...cambios],
    mensaje: `${nombreBoleta(boleta)}: corregida${textoIntactos(intactos)}`,
    intactos,
  }
}

/** Con `solo`, únicamente lo de ese depto. Con `persona`, además, lo suyo. */
function recalcular(b: BoletaCompleta, datos: Datos, solo?: string, persona?: string) {
  const { reparto } = calcular(b, datos, b.reparto?.pctManual, solo)
  const va = (m: Deseado) =>
    (!solo || parteDeBoleta(m) === solo) && (!persona || m.persona === persona)
  return { reparto, ...sincronizar(b, reparto, datos, Date.now(), va) }
}

export const textoIntactos = (intactos: Movimiento[]) =>
  intactos.length
    ? ` · no cambió lo que ya se movió: ${intactos.map((m) => `${m.concepto} (${plata(m.monto)})`).join(', ')}`
    : ''

/**
 * Después de cambiar `contrato`: rehace las boletas de su unidad que todavía tienen algo pendiente, y
 * las que le tocan a quien recién entra. `datos` ya lo trae cambiado; `antes` es como estaba, si
 * existía. El gas, solo si cambió la salida o si entra, y solo lo de esa persona: la diferencia la pone
 * la casa, para no cambiarle el monto a otro inquilino.
 */
export function rehacerPorContrato(datos: Datos, contrato: Contrato, antes?: Contrato) {
  const { unidad } = contrato
  const cambios: Cambio[] = []
  const intactos: Movimiento[] = []
  for (const b of datos.boletas) {
    if (b.estado !== 'cargada' || !estaCompleta(b) || !b.reparto) continue
    if (b.reparto.metodo === 'fijo') continue
    if (estaCerrado(datos, mesDe(b.vto1))) continue
    const esGas = b.reparto.metodo === 'puntos'
    const dias = diasDeContrato(contrato, b, datos.contratos)
    const entra = !antes && dias > 0
    if (esGas && !entra) {
      const otros = datos.contratos.filter((c) => c.unidad === unidad && c.id !== contrato.id)
      if (!antes || antes.salida === contrato.salida) continue
      if (otros.some((c) => diasDeContrato(c, b, datos.contratos))) continue
      if (dias === diasDeContrato(antes, b, otros)) continue
    }
    const suyos = movimientosDeBoleta(datos, b.id).filter((m) => m.unidad === unidad)
    const repartida =
      esGas || b.servicio === 'Agua' || (b.servicio === 'Luz' && b.medidorDe === unidad)
    const sinCobrar =
      entra ||
      suyos.length === 0 ||
      datos.movimientos.some(
        (m) => m.estado === 'Pendiente' && suyos.some((suyo) => raizDe(suyo) === raizDe(m)),
      )
    if (!repartida || !sinCobrar) continue
    const r = esGas
      ? recalcular(b, datos, unidad, entra ? contrato.inquilino : undefined)
      : recalcular(b, datos)
    if (r.reparto.cobrar[unidad] === b.reparto.cobrar[unidad] && !r.cambios.length) continue
    const reparto = esGas && entra ? sumarAlReparto(b.reparto, unidad, r.cambios, datos) : r.reparto
    cambios.push({ en: 'boletas', id: b.id, dato: { ...b, reparto } }, ...r.cambios)
    intactos.push(...r.intactos)
  }
  return { cambios, intactos }
}

/** Suma a lo de ese depto lo que se agregó en Movimientos: eso lo deja de poner la casa. */
function sumarAlReparto(antes: Reparto, unidad: string, cambios: Cambio[], datos: Datos): Reparto {
  const suma = sumar(cambios, (c) => {
    if (c.en !== 'movimientos') return 0
    const habia = datos.movimientos.find((m) => m.id === c.id)?.monto ?? 0
    return (c.dato?.monto ?? 0) - habia
  })
  const cobrar = { ...antes.cobrar, [unidad]: (antes.cobrar[unidad] ?? 0) + suma }
  return { ...antes, cobrar, casa: antes.casa - suma }
}
