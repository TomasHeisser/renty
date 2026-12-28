import { useSyncExternalStore } from 'react'

const PACIENCIA_MS = 1500
let enCamino = 0
let demorado = false
let reloj: ReturnType<typeof setTimeout> | undefined
const oyentes = new Set<() => void>()

function poner(nuevo: boolean) {
  if (nuevo === demorado) return
  demorado = nuevo
  for (const oyente of oyentes) oyente()
}

/** Sigue un cambio hasta que el servidor lo recibe. Con conexión llega enseguida y no se dice nada. */
export function esperarEnvio(envio: Promise<void>) {
  enCamino += 1
  reloj ??= setTimeout(() => poner(true), PACIENCIA_MS)
  const llegar = () => {
    enCamino -= 1
    if (enCamino > 0) return
    clearTimeout(reloj)
    reloj = undefined
    poner(false)
  }
  envio.then(llegar, llegar)
}

/** Si hay cambios en este dispositivo que el servidor todavía no recibió. */
export const useSinEnviar = () =>
  useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    () => demorado,
  )

export const hayEnCamino = () => enCamino > 0
