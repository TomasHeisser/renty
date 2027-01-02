/** Lo que se abre al lado de lo que se estaba mirando, en la computadora. */
const DETALLES = [
  /^\/movimientos\/./,
  /^\/ajustes\/./,
  /^\/cuentas\/./,
  /^\/contratos\/./,
  /^\/boletas\/./,
  /^\/cargar$/,
  /^\/cobrar(\/|$)/,
  /^\/pagar$/,
]
/** Lo que en el teléfono sube desde abajo, sobre su lista. */
const HOJAS = [/^\/movimientos\/./, /^\/ajustes\/./]
/** Se hacen desde cualquier lado: atrás sigue lo que se estaba mirando. */
const TAREAS = [/^\/cargar$/, /^\/cobrar(\/|$)/, /^\/pagar$/]

const alguna = (reglas: RegExp[], ruta: string) => reglas.some((regla) => regla.test(ruta))
export const esDetalle = (ruta: string) => alguna(DETALLES, ruta)
export const esHoja = (ruta: string) => alguna(HOJAS, ruta)
export const esTarea = (ruta: string) => alguna(TAREAS, ruta)
export const seccionDe = (ruta: string) => `/${ruta.split('/')[1] ?? ''}`

/** El orden de la barra de abajo. Lo que está dentro de Más va después. */
const ORDEN = ['/', '/movimientos', '/boletas', '/mas']
const lugarDe = (ruta: string) => {
  const i = ORDEN.indexOf(seccionDe(ruta))
  const hondo = ruta.split('/').length > 2 ? 0.25 : 0
  return (i === -1 ? ORDEN.length - 0.5 : i) + hondo
}

/** De qué lado entra una pantalla: desde donde se navega. Una tarea no viene de un costado. */
export function ladoDesde(antes: string | undefined, ahora: string) {
  if (antes === undefined || esTarea(antes) || esTarea(ahora)) return undefined
  const va = lugarDe(ahora) - lugarDe(antes)
  return va > 0 ? 'derecha' : va < 0 ? 'izquierda' : undefined
}
