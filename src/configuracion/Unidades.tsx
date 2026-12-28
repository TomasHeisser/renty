import { type FormEvent, useState } from 'react'
import { useParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import { campos, FilaTexto, Pie } from '../comun/campos.tsx'
import { Grupo, libro, Renglon, Vacio } from '../comun/libro.tsx'
import { guardarGeneral, guardarUnidad } from '../dominio/ajustes.ts'
import { UNIDADES_GAS } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useVolver } from '../navegacion/Volver.tsx'

export function Unidades() {
  const { config } = useDatos()
  const { guardarConConexion } = useGuardar()
  const [cuentas, setCuentas] = useState(config.cuentas)
  const [ocupado, setOcupado] = useState(false)
  const cambio = JSON.stringify(cuentas) !== JSON.stringify(config.cuentas)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setOcupado(true)
    await guardarConConexion((d) => guardarGeneral(d, { cuentas }))
    setOcupado(false)
  }

  return (
    <Pagina titulo="Unidades" volver="/configuracion">
      <div className={libro.pagina}>
        <Grupo>
          {config.unidades.map((u) => (
            <Renglon
              key={u.nombre}
              titulo={u.nombre}
              sub={[u.descripcion, u.epe && `EPE ${u.epe}`].filter(Boolean).join(' · ')}
              a={`/configuracion/unidades/${encodeURIComponent(u.nombre)}`}
              flecha
            />
          ))}
        </Grupo>
        <form className={campos.form} onSubmit={enviar}>
          <Grupo
            titulo="Las boletas de toda la casa"
            nota="Con estos números se reconoce de quién es cada boleta que llega."
          >
            {(
              [
                ['gas', 'Gas'],
                ['agua', 'Agua'],
                ['internet', 'Internet'],
              ] as const
            ).map(([clave, nombre]) => (
              <FilaTexto
                key={clave}
                nombre={nombre}
                valor={cuentas[clave]}
                alCambiar={(valor) => setCuentas({ ...cuentas, [clave]: valor })}
              />
            ))}
          </Grupo>
          {cambio && <Pie texto="Guardar" ocupado={ocupado} />}
        </form>
      </div>
    </Pagina>
  )
}

export function UnaUnidad() {
  const { nombre = '' } = useParams()
  const datos = useDatos()
  const { guardarConConexion } = useGuardar()
  const volver = useVolver('/configuracion/unidades')
  const actual = datos.config.unidades.find((u) => u.nombre === nombre)
  const [v, setV] = useState({ descripcion: actual?.descripcion ?? '', epe: actual?.epe ?? '' })
  const [ocupado, setOcupado] = useState(false)
  if (!actual) {
    return (
      <Pagina titulo="Unidad" volver="/configuracion/unidades">
        <Vacio>Esa unidad ya no está.</Vacio>
      </Pagina>
    )
  }
  const conLuz = (UNIDADES_GAS as readonly string[]).includes(nombre) || nombre === 'Kiosco'
  return (
    <Pagina titulo={nombre} volver="/configuracion/unidades">
      <form
        className={campos.form}
        onSubmit={async (evento) => {
          evento.preventDefault()
          setOcupado(true)
          const plan = await guardarConConexion((d) => guardarUnidad(d, { nombre, ...v }))
          setOcupado(false)
          if (plan) volver()
        }}
      >
        <Grupo
          nota={conLuz ? 'El número de cliente es el que figura en la boleta de luz.' : undefined}
        >
          <FilaTexto
            nombre="Descripción"
            valor={v.descripcion}
            alCambiar={(descripcion) => setV({ ...v, descripcion })}
          />
          {conLuz && (
            <FilaTexto
              nombre="Cliente de la EPE"
              inputMode="numeric"
              valor={v.epe}
              alCambiar={(epe) => setV({ ...v, epe: epe.replace(/\D/g, '') })}
            />
          )}
        </Grupo>
        <Pie texto="Guardar" ocupado={ocupado} />
      </form>
    </Pagina>
  )
}
