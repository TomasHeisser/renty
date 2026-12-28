import { type FormEvent, useState } from 'react'
import { useParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import {
  campos,
  FilaElegir,
  FilaFecha,
  FilaSiNo,
  FilaTexto,
  irAlPrimerProblema,
  Pie,
} from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Renglon, Vacio } from '../comun/libro.tsx'
import { borrarOcupacion, guardarOcupacion } from '../dominio/ajustes.ts'
import { personas } from '../dominio/contratos.ts'
import { fechaLarga, mayuscula, problemaDeFecha } from '../dominio/fechas.ts'
import { ocupacionDelDia } from '../dominio/reparto.ts'
import { CASA, UNIDADES_GAS } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useVolver } from '../navegacion/Volver.tsx'
import { Agregar } from './Agregar.tsx'

/** Cuántas personas hubo en cada unidad: con esto se reparte el gas. */
export function OcupacionDeUnidades() {
  const datos = useDatos()
  const hoy = useHoy()
  return (
    <Pagina titulo="Quién vive en cada unidad" volver="/configuracion">
      <div className={libro.pagina}>
        <Agregar a="/configuracion/ocupacion/nueva" texto="Cargar un cambio" />
        {UNIDADES_GAS.map((unidad) => {
          const suyas = datos.ocupacion
            .filter((o) => o.unidad === unidad)
            .sort((a, b) => b.desde.localeCompare(a.desde))
          const ahora = ocupacionDelDia(datos.ocupacion, unidad, hoy)
          return (
            <Grupo key={unidad} titulo={unidad}>
              {suyas.length === 0 && <Renglon titulo="Nada cargado: cuenta como vacía" apagado />}
              {suyas.map((o) => (
                <Renglon
                  key={o.id}
                  titulo={
                    mayuscula(personas(o.personas)) + (o.calefactor ? ', con calefactor' : '')
                  }
                  sub={[`Desde el ${fechaLarga(o.desde)}`, o.notas].filter(Boolean).join(' · ')}
                  cuanto={o === ahora ? 'Ahora' : undefined}
                  apagado={o !== ahora}
                  a={`/configuracion/ocupacion/${o.id}`}
                />
              ))}
            </Grupo>
          )
        })}
      </div>
    </Pagina>
  )
}

export function UnaOcupacion() {
  const { id = '' } = useParams()
  const datos = useDatos()
  const hoy = useHoy()
  const { guardarConConexion } = useGuardar()
  const volver = useVolver('/configuracion/ocupacion')
  const actual = datos.ocupacion.find((o) => o.id === id)
  const [v, setV] = useState({
    unidad: actual?.unidad ?? (CASA as string),
    desde: actual?.desde ?? hoy,
    personas: String(actual?.personas ?? 1),
    calefactor: actual?.calefactor ?? false,
    notas: actual?.notas ?? '',
  })
  const [reviso, setReviso] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  if (!actual && id !== 'nueva') {
    return (
      <Pagina titulo="Quién vive" volver="/configuracion/ocupacion">
        <Vacio>Eso ya no está.</Vacio>
      </Pagina>
    )
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setReviso(true)
    if (problemaDeFecha(v.desde)) {
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    setOcupado(true)
    const plan = await guardarConConexion((d) =>
      guardarOcupacion(d, actual?.id ?? null, { ...v, personas: Number(v.personas) }),
    )
    setOcupado(false)
    if (plan) volver()
  }

  const cuantas = [...new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, Number(v.personas)])].sort(
    (a, b) => a - b,
  )
  return (
    <Pagina titulo={actual ? 'Corregir' : 'Cargar un cambio'} volver="/configuracion/ocupacion">
      <form className={campos.form} onSubmit={enviar} noValidate>
        <Grupo nota="Vale hasta el próximo cambio de esa unidad. No cambia las boletas ya cargadas.">
          <FilaElegir
            nombre="Unidad"
            valor={v.unidad}
            alCambiar={(unidad) => setV({ ...v, unidad })}
            opciones={UNIDADES_GAS.map((u) => [u, u])}
          />
          <FilaElegir
            nombre="Hay"
            valor={v.personas}
            alCambiar={(n) => setV({ ...v, personas: n })}
            opciones={cuantas.map((n) => [String(n), n === 0 ? 'Nadie' : mayuscula(personas(n))])}
          />
          <FilaFecha
            nombre="Desde el"
            valor={v.desde}
            alCambiar={(desde) => setV({ ...v, desde })}
            problema={reviso ? problemaDeFecha(v.desde) : ''}
          />
          {v.unidad === CASA && v.personas !== '0' && (
            <FilaSiNo
              nombre="Calefactor"
              valor={v.calefactor}
              alCambiar={(calefactor) => setV({ ...v, calefactor })}
            />
          )}
          <FilaTexto
            nombre="Notas"
            valor={v.notas}
            alCambiar={(notas) => setV({ ...v, notas })}
            placeholder="Opcional"
          />
        </Grupo>
        <Pie texto="Guardar" ocupado={ocupado}>
          {actual && (
            <button
              type="button"
              className={botones.danger}
              disabled={ocupado}
              onClick={async () => {
                setOcupado(true)
                const plan = await guardarConConexion((d) => borrarOcupacion(d, actual.id))
                setOcupado(false)
                if (plan) volver()
              }}
            >
              Borrar
            </button>
          )}
        </Pie>
      </form>
    </Pagina>
  )
}
