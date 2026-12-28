import { conSigno, plata, plataEntera } from '../dominio/plata.ts'
import { useMontosOcultos } from './ocultar.ts'

type Props = {
  centavos: number
  /** `siempre`: con + o −. `gasto`: el que sale lleva −, también con un número positivo. */
  signo?: 'siempre' | 'gasto'
  /** Con centavos, como en una boleta. */
  exacto?: boolean
  /** El saldo y los totales se pueden ocultar. El detalle queda siempre a la vista. */
  privado?: boolean
}

/** Todo monto se muestra con este componente. */
export function Monto({ centavos, signo, exacto, privado }: Props) {
  const oculto = useMontosOcultos() && privado
  // Siempre la misma cantidad de puntos: el largo o el signo también darían información.
  if (oculto) {
    return (
      <>
        <span aria-hidden="true">$ ••••</span>
        <span className="visually-hidden">Monto oculto</span>
      </>
    )
  }
  if (signo === 'siempre') return conSigno(centavos)
  if (signo === 'gasto' && centavos) return `−${plataEntera(Math.abs(centavos))}`
  return exacto ? plata(centavos) : plataEntera(centavos)
}
