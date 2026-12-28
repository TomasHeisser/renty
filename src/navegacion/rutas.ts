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
