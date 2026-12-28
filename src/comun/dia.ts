import { useSyncExternalStore } from 'react'
import { type Fecha, hoyEs, type Mes, mesDe } from '../dominio/fechas.ts'

/*
 * El día de hoy y el mes que se está mirando. Una app instalada queda abierta varios días: al volver
 * se revisa si cambió la fecha.
 */
let hoy = hoyEs()
/** `null`: el de hoy, aunque cambie. */
let elegido: Mes | null = null
const oyentes = new Set<() => void>()
const avisarles = () => {
  for (const oyente of oyentes) oyente()
}

function mirar() {
  const ahora = hoyEs()
  if (ahora === hoy) return
  hoy = ahora
  avisarles()
}

let reloj: ReturnType<typeof setInterval> | undefined
function suscribir(oyente: () => void) {
  oyentes.add(oyente)
  if (oyentes.size === 1) {
    document.addEventListener('visibilitychange', mirar)
    reloj = setInterval(mirar, 60_000)
  }
  return () => {
    oyentes.delete(oyente)
    if (oyentes.size > 0) return
    document.removeEventListener('visibilitychange', mirar)
    clearInterval(reloj)
  }
}

export const useHoy = (): Fecha => useSyncExternalStore(suscribir, () => hoy)
export const useMes = (): Mes => useSyncExternalStore(suscribir, () => elegido ?? mesDe(hoy))

export function elegirMes(mes: Mes) {
  elegido = mes === mesDe(hoy) ? null : mes
  avisarles()
}

/** Para las pruebas. */
export function ponerHoy(fecha: Fecha) {
  hoy = fecha
  elegido = null
  avisarles()
}
