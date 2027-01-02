import type { ChangeEvent, InputHTMLAttributes } from 'react'
import { leerPlata, plataEnCampo, separarMiles } from '../dominio/plata.ts'

export type CampoPlataProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  valor: string
  alCambiar: (valor: string) => void
  /** Los montos de una boleta conservan sus centavos. Los demás se redondean al salir del campo. */
  exacto?: boolean
}

/** Un campo para montos: separa los miles mientras se escribe. */
export function CampoPlata({ valor, alCambiar, exacto, onBlur, ...campo }: CampoPlataProps) {
  function cambiar({ target }: ChangeEvent<HTMLInputElement>) {
    const escrito = target.value.replace(/[$\s]/g, '')
    const texto = separarMiles(escrito, valor)
    if (texto !== target.value) {
      const cursor = target.selectionStart ?? target.value.length
      const lugar = lugarAntesDe(texto, target.value.slice(cursor))
      target.value = texto
      // Escribir el valor manda el cursor al final: se lo deja entre los mismos números.
      target.setSelectionRange(lugar, lugar)
    }
    alCambiar(texto)
  }

  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      {...campo}
      value={valor}
      onChange={cambiar}
      onBlur={(evento) => {
        // Lo que hay en el campo: recién escrito, `valor` todavía puede ser el de antes.
        const centavos = exacto ? null : leerPlata(evento.target.value)
        if (centavos !== null) alCambiar(plataEnCampo(centavos))
        onBlur?.(evento)
      }}
    />
  )
}

/** Dónde empieza en `texto` lo que quedaba a la derecha del cursor, sin contar los puntos. */
function lugarAntesDe(texto: string, resto: string): number {
  let faltan = resto.replaceAll('.', '').length
  let lugar = texto.length
  while (faltan > 0 && lugar > 0) {
    lugar -= 1
    if (texto[lugar] !== '.') faltan -= 1
  }
  // Antes del punto y no después: si no, al borrar hacia atrás no pasaría nada.
  return texto[lugar - 1] === '.' && lugar < texto.length ? lugar - 1 : lugar
}
