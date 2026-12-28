/** Un id que nunca se repite, aunque se cargue sin conexión desde dos dispositivos. */
export function nuevoId(prefijo: string, ahora = Date.now()): string {
  return `${prefijo}-${ahora.toString(36)}-${crypto.randomUUID().slice(0, 8)}`
}
