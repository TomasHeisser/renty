import { useDatos } from '../almacen/contexto.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, RenglonTilde } from '../comun/libro.tsx'
import { textoMovida } from '../dominio/cobros.ts'
import { avisoDeInicio, estaCerrado, moverPorCierre } from '../dominio/cuentas.ts'
import { diasEntre, esFecha, mesDe, nombreMes } from '../dominio/fechas.ts'

const MUY_LEJOS = 365

/** Lo que conviene saber de esa fecha antes de guardar. Va debajo del campo, que es donde se mira. */
export function useAvisoDeFecha(fecha: string): string {
  const datos = useDatos()
  const hoy = useHoy()
  if (!esFecha(fecha)) return ''
  const movida = moverPorCierre(fecha, datos)
  if (movida) return textoMovida(movida)
  const deAntes = avisoDeInicio(fecha, datos)
  if (deAntes) return deAntes
  return Math.abs(diasEntre(hoy, fecha)) > MUY_LEJOS ? 'Está a más de un año de hoy: revisala' : ''
}

/** Si la fecha cae en un mes cerrado, hay que confirmarlo antes de guardar. */
export function Lugar({
  fecha,
  enCerrado,
  alCambiar,
}: {
  fecha: string
  enCerrado: boolean
  alCambiar: (enCerrado: boolean) => void
}) {
  const datos = useDatos()
  if (!esFecha(fecha) || moverPorCierre(fecha, datos) || !estaCerrado(datos, mesDe(fecha))) {
    return null
  }
  return (
    <Grupo
      nota={
        avisoDeInicio(fecha, datos)
          ? undefined
          : 'El cierre sigue igual: se compensa con un ajuste.'
      }
    >
      <RenglonTilde
        tildado={enCerrado}
        alCambiar={alCambiar}
        titulo={`Registrar en ${nombreMes(mesDe(fecha))}`}
        sub="Mes cerrado: tildalo para poder guardar"
      />
    </Grupo>
  )
}
