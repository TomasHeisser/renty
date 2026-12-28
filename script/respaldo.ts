import type { Escrita, HojaNueva } from '../src/dominio/hojas.ts'
import { CARPETA_RESPALDOS } from './archivos.ts'
import { contarEstado, guardar, leerLista, leerTodo } from './base.ts'
import type { Planilla } from './google.ts'
import { deHoja, HOJA_DATOS, hojasDelRespaldo } from './hojas.ts'

const NOMBRE = 'Renty · Respaldo'
const PLANILLA = 'respaldoPlanilla'
const CUANTOS = 'respaldoCuantos'
const DATOS_NUEVOS = `${HOJA_DATOS} (nuevos)`
/** Las listas que en el uso normal no se achican. */
const NO_BAJAN = [
  'movimientos',
  'boletas',
  'contratos',
  'alquileres',
  'cierres',
  'historial',
] as const
const FORMATOS = { texto: '@', plata: '"$"#,##0.00', fecha: 'dd/mm/yyyy', numero: '0.##' }

/** Un texto que empieza así, Sheets lo toma como una fórmula. */
const sinFormula = (v: Escrita) => (typeof v === 'string' && /^[=+@'-]/.test(v) ? `'${v}` : v)

const propiedades = () => PropertiesService.getScriptProperties()

/** Siempre la misma planilla. Lo que tenía antes queda en su historial de versiones. */
export function respaldar(): string {
  const datos = leerTodo()
  const antes = JSON.parse(propiedades().getProperty(CUANTOS) ?? '{}') as Record<string, number>
  const cuantos = Object.fromEntries(NO_BAJAN.map((lista) => [lista, datos[lista].length]))
  // Un error en Renty no debe llegar al respaldo: justo ahí es cuando hace falta el anterior.
  const faltan = NO_BAJAN.find((lista) => (cuantos[lista] ?? 0) < (antes[lista] ?? 0) / 2)
  if (faltan) {
    throw new Error(`Hay muchos menos ${faltan} que en el último respaldo: no se reemplazó.`)
  }
  const id = propiedades().getProperty(PLANILLA)
  const planilla = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create(NOMBRE)
  if (!id) {
    propiedades().setProperty(PLANILLA, planilla.getId())
    planilla.setSpreadsheetLocale('es_AR')
    DriveApp.getFileById(planilla.getId()).moveTo(DriveApp.getFolderById(CARPETA_RESPALDOS))
  }
  escribir(planilla, hojasDelRespaldo(datos))
  propiedades().setProperty(CUANTOS, JSON.stringify(cuantos))
  contarEstado('respaldo', { cuando: Date.now(), link: planilla.getUrl() })
  return 'Respaldo al día.'
}

function escribir(planilla: Planilla, hojas: HojaNueva[]) {
  // La que sirve para restaurar se escribe entera en una hoja nueva antes de sacar la anterior: si se
  // corta en el medio, siempre queda una completa.
  const paraRestaurar = hojas.find((h) => h.nombre === HOJA_DATOS)
  if (paraRestaurar) {
    llenar(planilla, { ...paraRestaurar, nombre: DATOS_NUEVOS }, hojas.length)
    SpreadsheetApp.flush()
    const anterior = planilla.getSheetByName(HOJA_DATOS)
    if (anterior) planilla.deleteSheet(anterior)
    planilla.getSheetByName(DATOS_NUEVOS)?.setName(HOJA_DATOS)
  }
  hojas.forEach((hoja, i) => {
    if (hoja !== paraRestaurar) llenar(planilla, hoja, i)
  })
  const nombres = new Set(hojas.map((h) => h.nombre))
  for (const hoja of planilla.getSheets()) {
    if (!nombres.has(hoja.getName())) planilla.deleteSheet(hoja)
  }
  SpreadsheetApp.flush()
}

function llenar(planilla: Planilla, { nombre, formas, filas, oculta }: HojaNueva, i: number) {
  const hoja = planilla.getSheetByName(nombre) ?? planilla.insertSheet(nombre, i)
  const alto = filas.length
  const ancho = formas.length
  if (hoja.getMaxRows() < alto) hoja.insertRowsAfter(hoja.getMaxRows(), alto - hoja.getMaxRows())
  if (hoja.getMaxColumns() < ancho) {
    hoja.insertColumnsAfter(hoja.getMaxColumns(), ancho - hoja.getMaxColumns())
  }
  hoja.clear()
  formas.forEach((forma, columna) => {
    hoja.getRange(1, columna + 1, alto, 1).setNumberFormat(FORMATOS[forma])
  })
  hoja.getRange(1, 1, alto, ancho).setValues(filas.map((fila) => fila.map(sinFormula)))
  hoja.getRange(1, 1, 1, ancho).setFontWeight('bold')
  hoja.setFrozenRows(1)
  if (oculta) hoja.hideSheet()
}

/**
 * Reemplaza lo que hay en Renty por estos datos, tal cual. Lo que no esté en la lista se borra, también
 * lo que servía para Deshacer: ya no correspondería.
 */
export function reemplazarTodo(nuevos: { en: string; id: string; dato: object }[]) {
  const listas = [...new Set(nuevos.map((n) => n.en))]
  if (!listas.includes('movimientos') || !listas.includes('config')) {
    throw new Error('Faltan los movimientos o la configuración: no se tocó nada.')
  }
  const van = new Set(nuevos.map((n) => `${n.en}/${n.id}`))
  const sobran = [
    ...['movimientos', 'boletas', 'contratos', 'alquileres', 'ocupacion', 'reglas'],
    ...['cierres', 'ajustes', 'seguros', 'historial', 'operaciones', 'pedidos', 'borradores'],
  ].flatMap((en) =>
    leerLista(en, true)
      .filter(({ id }) => !van.has(`${en}/${id}`))
      .map(({ id }) => ({ en, id, dato: null, si: 'cualquiera' as const })),
  )
  guardar([...nuevos.map((n) => ({ ...n, si: 'cualquiera' as const })), ...sobran])
}

/** Solo desde el editor de Google, si algún día hace falta: vuelve Renty al último respaldo. */
export function restaurar(): string {
  const id = propiedades().getProperty(PLANILLA)
  if (!id) throw new Error('Todavía no hay un respaldo.')
  const planilla = SpreadsheetApp.openById(id)
  const hoja = planilla.getSheetByName(HOJA_DATOS) ?? planilla.getSheetByName(DATOS_NUEVOS)
  if (!hoja) throw new Error('El respaldo no tiene los datos.')
  const datos = deHoja(hoja.getRange(1, 1, hoja.getLastRow(), 3).getValues())
  reemplazarTodo(datos)
  return `Listo: ${datos.length} datos vueltos a cargar.`
}
