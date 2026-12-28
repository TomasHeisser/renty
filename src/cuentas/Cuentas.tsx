import { useDatos } from '../almacen/contexto.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Renglon, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { mesDe, sumarMeses } from '../dominio/fechas.ts'
import { deudores, textoMeses } from '../dominio/inicio.ts'
import { Pagina } from '../navegacion/Pagina.tsx'

/** Quién debe algo, ahora o más adelante. Al tocarlo aparece el mensaje para mandarle. */
export function Cuentas() {
  const datos = useDatos()
  const hoy = useHoy()
  const mes = mesDe(hoy)
  const ahora = deudores(datos, mes, hoy)
  const despues = deudores(datos, sumarMeses(mes, 240), hoy).filter(
    (d) => !ahora.some((a) => a.persona === d.persona),
  )
  const renglon = (d: (typeof ahora)[number]) => (
    <Renglon
      key={d.persona}
      titulo={d.persona}
      sub={`${d.unidades.join(', ')} · ${textoMeses(d.movimientos)}`}
      cuanto={<Monto centavos={d.total} />}
      tono={d.vencido ? 'rojo' : undefined}
      a={`/cuentas/${encodeURIComponent(d.persona)}`}
    />
  )
  const conNombre = (d: (typeof ahora)[number]) => d.persona !== ''
  return (
    <Pagina titulo="Estado de cuenta">
      <div className={libro.pagina}>
        {ahora.length + despues.length === 0 && <Vacio>Nadie debe nada.</Vacio>}
        {ahora.some(conNombre) && (
          <Grupo titulo="Deben ahora">{ahora.filter(conNombre).map(renglon)}</Grupo>
        )}
        {despues.some(conNombre) && (
          <Grupo titulo="Más adelante">{despues.filter(conNombre).map(renglon)}</Grupo>
        )}
      </div>
    </Pagina>
  )
}
