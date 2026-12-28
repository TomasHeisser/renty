// Los datos propios, que no están en el código. Sin ellos Renty no encontraría lo que ya está cargado: por
// eso no se publica nada si falta alguno.
import { loadEnv } from 'vite'

const NECESARIOS = [
  'VITE_FIREBASE_REAL',
  'VITE_FIREBASE_PRUEBAS',
  'RENTY_DUENO',
  'VITE_CASA',
  'VITE_LOCALES',
  'VITE_ALQUILER_PROPIO',
  'VITE_LEGALES',
  'VITE_FAMILIA',
  'VITE_DOMICILIO',
  'VITE_CARPETAS',
  'VITE_CARPETA_RESPALDOS',
]

export function datosPropios(): Record<string, string> {
  const datos = loadEnv('production', process.cwd(), ['VITE_', 'RENTY_'])
  const faltan = NECESARIOS.filter((clave) => !datos[clave])
  if (faltan.length) throw new Error(`Falta en .env.production.local: ${faltan.join(', ')}.`)
  return datos
}

if (import.meta.main) datosPropios()
