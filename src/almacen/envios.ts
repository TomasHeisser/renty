import type { Operacion } from './almacen.ts'

/*
 * Las operaciones que el servidor todavía no confirmó. Quedan en el dispositivo para que, si la app
 * se cierra sin conexión, la próxima vez se sepa si llegaron.
 */
const CLAVE = 'renty:enviando'
type Envio = Pick<Operacion, 'id' | 'mensaje'>

export function pendientesDeEnvio(): Envio[] {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '[]')
  } catch {
    return []
  }
}

const guardar = (envios: Envio[]) => {
  if (envios.length > 0) localStorage.setItem(CLAVE, JSON.stringify(envios))
  else localStorage.removeItem(CLAVE)
}

export const anotarEnvio = ({ id, mensaje }: Envio) =>
  guardar([...pendientesDeEnvio(), { id, mensaje }])
export const olvidarEnvio = (id: string) =>
  guardar(pendientesDeEnvio().filter((envio) => envio.id !== id))
