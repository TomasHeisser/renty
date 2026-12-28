import { type FormEvent, useState } from 'react'
import { useParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import {
  campos,
  FilaElegir,
  FilaOpciones,
  FilaSiNo,
  FilaTexto,
  irAlPrimerProblema,
  Pie,
} from '../comun/campos.tsx'
import { Grupo, libro, Plegado, Renglon, Vacio } from '../comun/libro.tsx'
import { esFija, guardarCategoria } from '../dominio/ajustes.ts'
import { CASA, type Categoria, GENERAL, type Tipo } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useVolver } from '../navegacion/Volver.tsx'
import { Agregar } from './Agregar.tsx'

const ruta = (c: Categoria) => `/configuracion/categorias/${encodeURIComponent(c.nombre)}`

export function Categorias() {
  const { categorias } = useDatos().config
  const activas = (tipo: Tipo) => categorias.filter((c) => c.tipo === tipo && !c.archivada)
  const archivadas = categorias.filter((c) => c.archivada)
  const renglon = (c: Categoria) => (
    <Renglon key={c.nombre} titulo={c.nombre} sub={c.uso} a={ruta(c)} flecha />
  )
  return (
    <Pagina titulo="Categorías" volver="/configuracion">
      <div className={libro.pagina}>
        <Agregar a="/configuracion/categorias/nueva" texto="Nueva categoría" />
        <Grupo titulo="Gastos">{activas('Gasto').map(renglon)}</Grupo>
        <Grupo titulo="Ingresos">{activas('Ingreso').map(renglon)}</Grupo>
        {archivadas.length > 0 && (
          <Grupo>
            <Plegado titulo="Archivadas">{archivadas.map(renglon)}</Plegado>
          </Grupo>
        )}
      </div>
    </Pagina>
  )
}

export function UnaCategoria() {
  const { nombre: pedida = '' } = useParams()
  const datos = useDatos()
  const { guardarConConexion } = useGuardar()
  const volver = useVolver('/configuracion/categorias')
  const nueva = pedida === 'nueva'
  const actual = datos.config.categorias.find((c) => c.nombre === pedida)
  const [v, setV] = useState({
    nombre: actual?.nombre ?? '',
    tipo: actual?.tipo ?? ('Gasto' as Tipo),
    uso: actual?.uso ?? '',
    // Vacía: la de siempre, que es General en los ingresos y la casa en los gastos.
    unidad: actual?.unidad ?? '',
    archivada: actual?.archivada ?? false,
  })
  const [reviso, setReviso] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  if (!actual && !nueva) {
    return (
      <Pagina titulo="Categoría" volver="/configuracion/categorias">
        <Vacio>Esa categoría ya no está.</Vacio>
      </Pagina>
    )
  }
  const fija = actual !== undefined && esFija(actual.nombre)
  const usos = datos.movimientos.filter((m) => m.categoria === actual?.nombre).length

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setReviso(true)
    if (!v.nombre.trim()) {
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    const { unidad, archivada, ...resto } = v
    const dato: Categoria = {
      ...resto,
      ...(unidad && { unidad }),
      ...(archivada && { archivada }),
    }
    setOcupado(true)
    const plan = await guardarConConexion((d) => guardarCategoria(d, actual?.nombre ?? null, dato))
    setOcupado(false)
    if (plan) volver()
  }

  return (
    <Pagina titulo={actual?.nombre ?? 'Nueva categoría'} volver="/configuracion/categorias">
      <form className={campos.form} onSubmit={enviar} noValidate>
        <Grupo
          nota={
            fija
              ? 'La app la usa por su nombre: no se puede renombrar ni archivar.'
              : usos > 0
                ? `Si cambiás el nombre, cambia también en lo ya cargado (${usos}).`
                : undefined
          }
        >
          <FilaTexto
            nombre="Nombre"
            valor={v.nombre}
            alCambiar={(nombre) => setV({ ...v, nombre })}
            disabled={fija}
            problema={reviso && !v.nombre.trim() ? 'Falta el nombre.' : ''}
          />
          {nueva && (
            <FilaOpciones
              nombre="Es un"
              opciones={[
                ['Gasto', 'Gasto'],
                ['Ingreso', 'Ingreso'],
              ]}
              valor={v.tipo}
              alCambiar={(tipo) => setV({ ...v, tipo })}
            />
          )}
          <FilaTexto
            nombre="Para qué"
            valor={v.uso}
            alCambiar={(uso) => setV({ ...v, uso })}
            placeholder="Opcional"
          />
          <FilaElegir
            nombre="Unidad que propone"
            valor={v.unidad}
            alCambiar={(unidad) => setV({ ...v, unidad })}
            opciones={[
              ['', `La de siempre (${v.tipo === 'Ingreso' ? GENERAL : CASA})`],
              ...datos.config.unidades.map((u) => [u.nombre, u.nombre] as const),
            ]}
          />
          {actual && !fija && (
            <FilaSiNo
              nombre="Archivada"
              valor={v.archivada}
              alCambiar={(archivada) => setV({ ...v, archivada })}
              ayuda="No aparece al cargar. Lo que ya la usa no cambia."
            />
          )}
        </Grupo>
        <Pie texto="Guardar" ocupado={ocupado} />
      </form>
    </Pagina>
  )
}
