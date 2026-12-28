import { iguales } from './cobros.ts'
import { personas } from './contratos.ts'
import { type Fecha, fechaLarga, problemaDeFecha } from './fechas.ts'
import { nuevoId } from './ids.ts'
import { valorDeRegla } from './reparto.ts'
import {
  ALQUILER_PROPIO,
  Aviso,
  type Cambio,
  type Categoria,
  type ConceptoRegla,
  type Config,
  type Datos,
  FACTURAS,
  limpio,
  llano,
  type Ocupacion,
  type Plan,
  type Regla,
  type Seguro,
  type Unidad,
} from './tipos.ts'

// Lo que se cambia desde Ajustes: categorías, unidades, puntos del gas, ocupación y seguros.

const conConfig = (datos: Datos, cambio: Partial<Config>): Cambio => ({
  en: 'config',
  id: 'general',
  dato: { ...datos.config, ...cambio },
})

/** Las que la app usa por su nombre: se pueden describir, pero no renombrar ni archivar. */
export const esFija = (nombre: string) =>
  [
    'Alquiler',
    'Reintegro servicios',
    'Otros ingresos',
    'Otros gastos',
    ALQUILER_PROPIO,
    ...FACTURAS,
  ].includes(nombre)

export function guardarCategoria(datos: Datos, antes: string | null, nueva: Categoria): Plan {
  const nombre = limpio(nueva.nombre)
  if (!nombre) throw new Aviso('Falta el nombre.')
  const { categorias } = datos.config
  if (categorias.some((c) => c.nombre !== antes && llano(c.nombre) === llano(nombre))) {
    throw new Aviso(`Ya hay una categoría ${nombre}.`)
  }
  const vieja = categorias.find((c) => c.nombre === antes)
  if (antes && !vieja) throw new Aviso('Esa categoría ya no está.')
  if (vieja && esFija(vieja.nombre) && (nombre !== vieja.nombre || nueva.archivada)) {
    throw new Aviso(`${vieja.nombre} la usa la app: no se puede renombrar ni archivar.`)
  }
  const dato: Categoria = {
    ...nueva,
    nombre,
    uso: limpio(nueva.uso),
    tipo: vieja?.tipo ?? nueva.tipo,
  }
  const cambios: Cambio[] = [
    conConfig(datos, {
      categorias: vieja ? categorias.map((c) => (c === vieja ? dato : c)) : [...categorias, dato],
    }),
  ]
  if (vieja && vieja.nombre !== nombre) {
    for (const m of datos.movimientos) {
      if (m.categoria !== vieja.nombre) continue
      cambios.push({ en: 'movimientos', id: m.id, dato: { ...m, categoria: nombre } })
    }
    for (const h of datos.historial) {
      if (!h.filas.some((f) => f.categoria === vieja.nombre)) continue
      const filas = h.filas.map((f) =>
        f.categoria === vieja.nombre ? { ...f, categoria: nombre } : f,
      )
      cambios.push({ en: 'historial', id: h.id, dato: { ...h, filas } })
    }
  }
  return { cambios, mensaje: `Categoría ${nombre}: guardada` }
}

export function guardarUnidad(datos: Datos, unidad: Unidad): Plan {
  const { unidades } = datos.config
  if (!unidades.some((u) => u.nombre === unidad.nombre)) throw new Aviso('Esa unidad ya no está.')
  const dato = { ...unidad, descripcion: limpio(unidad.descripcion), epe: unidad.epe.trim() }
  if (dato.epe && !/^\d{5,8}$/.test(dato.epe)) {
    throw new Aviso('El número de cliente de la EPE tiene 7 cifras.')
  }
  const repetida = unidades.find((u) => u.nombre !== dato.nombre && u.epe && u.epe === dato.epe)
  if (repetida) throw new Aviso(`Ese número ya es el de ${repetida.nombre}.`)
  return {
    cambios: [
      conConfig(datos, { unidades: unidades.map((u) => (u.nombre === dato.nombre ? dato : u)) }),
    ],
    mensaje: `${unidad.nombre}: guardada`,
  }
}

export function guardarGeneral(
  datos: Datos,
  cambio: Partial<Pick<Config, 'redondeo' | 'cuentas'>>,
): Plan {
  if (cambio.redondeo !== undefined && !(cambio.redondeo >= 100)) {
    throw new Aviso('El redondeo tiene que ser de $1 o más.')
  }
  return { cambios: [conConfig(datos, cambio)], mensaje: 'Ajustes guardados' }
}

export type CambioDeRegla = Pick<Regla, 'servicio' | 'unidad' | 'concepto' | 'valor'>

/**
 * Cambia puntos o porcentajes desde una fecha. Las boletas con consumo de antes siguen con los
 * anteriores.
 */
export function guardarReglas(datos: Datos, desde: Fecha, nuevas: CambioDeRegla[]): Plan {
  const problema = problemaDeFecha(desde)
  if (problema) throw new Aviso(problema)
  const cambios: Cambio[] = []
  for (const n of nuevas) {
    if (!(n.valor >= 0 && n.valor <= 100)) throw new Aviso(`Revisá el valor de ${n.unidad}.`)
    const { servicio, unidad, concepto, valor } = n
    if (valorDeRegla(datos.reglas, servicio, unidad, concepto, desde) === valor) continue
    const mismoDia = datos.reglas.find(
      (r) =>
        r.desde === desde &&
        r.servicio === servicio &&
        r.unidad === unidad &&
        r.concepto === concepto,
    )
    const id = mismoDia?.id ?? nuevoId('r')
    cambios.push({ en: 'reglas', id, dato: { ...mismoDia, ...n, id, desde } })
  }
  if (!cambios.length) throw new Aviso('No cambiaste nada.')
  return { cambios, mensaje: `Reparto guardado, desde el ${fechaLarga(desde)}` }
}

export const CONCEPTOS_GAS: { concepto: ConceptoRegla; nombre: string }[] = [
  { concepto: 'Puntos vacía', nombre: 'Vacía' },
  { concepto: 'Puntos con 1 persona', nombre: '1 persona' },
  { concepto: 'Puntos por persona extra', nombre: 'Cada una más' },
  { concepto: 'Calefactor', nombre: 'Calefactor' },
]

export function guardarOcupacion(
  datos: Datos,
  id: string | null,
  campos: Omit<Ocupacion, 'id' | 'v'>,
): Plan {
  const problema = problemaDeFecha(campos.desde)
  if (problema) throw new Aviso(problema)
  if (!Number.isInteger(campos.personas) || campos.personas < 0 || campos.personas > 20) {
    throw new Aviso('Revisá cuántas personas hay (de 0 a 20).')
  }
  const repetida = datos.ocupacion.find(
    (o) => o.id !== id && o.unidad === campos.unidad && o.desde === campos.desde,
  )
  if (repetida) {
    throw new Aviso(`Ya está cargado ${personas(repetida.personas)} desde ese día: corregí ese.`)
  }
  const antes = datos.ocupacion.find((o) => o.id === id)
  const dato: Ocupacion = {
    ...antes,
    ...campos,
    id: antes?.id ?? nuevoId('o'),
    calefactor: campos.personas > 0 && campos.calefactor,
    notas: limpio(campos.notas),
  }
  if (antes && iguales(antes, dato)) throw new Aviso('No cambiaste nada.')
  return {
    cambios: [{ en: 'ocupacion', id: dato.id, dato }],
    mensaje: `${dato.unidad}: ${personas(dato.personas)} desde el ${fechaLarga(dato.desde)}`,
  }
}

export function borrarOcupacion(datos: Datos, id: string): Plan {
  const o = datos.ocupacion.find((x) => x.id === id)
  if (!o) throw new Aviso('Eso ya no está.')
  return {
    cambios: [{ en: 'ocupacion', id, dato: null }],
    mensaje: `${o.unidad}: borrado lo del ${fechaLarga(o.desde)}`,
  }
}

export function guardarSeguro(
  datos: Datos,
  id: string | null,
  campos: Omit<Seguro, 'id' | 'v'>,
): Plan {
  if (!limpio(campos.concepto)) throw new Aviso('Falta qué seguro es.')
  const problema = problemaDeFecha(campos.hasta) || (campos.desde && problemaDeFecha(campos.desde))
  if (problema) throw new Aviso(problema)
  if (campos.desde && campos.hasta <= campos.desde) throw new Aviso('Vence antes de empezar.')
  const antes = datos.seguros.find((s) => s.id === id)
  const dato: Seguro = { ...antes, ...campos, id: antes?.id ?? nuevoId('s') }
  if (antes && iguales(antes, dato)) throw new Aviso('No cambiaste nada.')
  return {
    cambios: [{ en: 'seguros', id: dato.id, dato }],
    mensaje: `${dato.concepto}: hasta el ${fechaLarga(dato.hasta)}`,
  }
}
