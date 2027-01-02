import { type FormEvent, useState } from 'react'
import { useParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import {
  campos,
  FilaFecha,
  FilaLarga,
  FilaPlata,
  FilaTexto,
  irAlPrimerProblema,
  Pie,
} from '../comun/campos.tsx'
import { Grupo, libro, Renglon, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { guardarSeguro } from '../dominio/ajustes.ts'
import { fechaLarga, problemaDeFecha } from '../dominio/fechas.ts'
import { esIlegible, leerPlata, NO_SE_ENTIENDE, plataEnCampo } from '../dominio/plata.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useVolver } from '../navegacion/Volver.tsx'
import { Agregar } from './Agregar.tsx'

export function Seguros() {
  const { seguros } = useDatos()
  return (
    <Pagina titulo="Seguros" volver="/configuracion">
      <div className={libro.pagina}>
        <Agregar a="/configuracion/seguros/nuevo" texto="Nuevo seguro" />
        {seguros.length === 0 && <Vacio>No hay ninguno.</Vacio>}
        {seguros.length > 0 && (
          <Grupo nota="La app avisa 15 días antes de que venza.">
            {seguros.map((s) => (
              <Renglon
                key={s.id}
                titulo={s.concepto}
                sub={`${s.proveedor} · hasta el ${fechaLarga(s.hasta)}`}
                cuanto={<Monto centavos={s.monto} />}
                a={`/configuracion/seguros/${s.id}`}
              />
            ))}
          </Grupo>
        )}
      </div>
    </Pagina>
  )
}

export function UnSeguro() {
  const { id = '' } = useParams()
  const { seguros } = useDatos()
  const { guardarConConexion } = useGuardar()
  const volver = useVolver('/configuracion/seguros')
  const actual = seguros.find((s) => s.id === id)
  const [v, setV] = useState({
    concepto: actual?.concepto ?? '',
    proveedor: actual?.proveedor ?? '',
    desde: (actual?.desde as string | undefined) ?? '',
    hasta: actual?.hasta ?? '',
    monto: actual ? plataEnCampo(actual.monto) : '',
    notas: actual?.notas ?? '',
  })
  const [reviso, setReviso] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  if (!actual && id !== 'nuevo') {
    return (
      <Pagina titulo="Seguro" volver="/configuracion/seguros">
        <Vacio>Ese seguro ya no está.</Vacio>
      </Pagina>
    )
  }
  const ver = (problema: string) => (reviso ? problema : '')

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setReviso(true)
    if (!v.concepto.trim() || problemaDeFecha(v.hasta) || esIlegible(v.monto)) {
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    setOcupado(true)
    const plan = await guardarConConexion((d) =>
      guardarSeguro(d, actual?.id ?? null, { ...v, monto: leerPlata(v.monto) ?? 0 }),
    )
    setOcupado(false)
    if (plan) volver()
  }

  return (
    <Pagina titulo={actual?.concepto ?? 'Nuevo seguro'} volver="/configuracion/seguros">
      <form className={campos.form} onSubmit={enviar} noValidate>
        <Grupo nota="Es solo el aviso del vencimiento: el pago se carga como un gasto.">
          <FilaTexto
            nombre="Qué asegura"
            valor={v.concepto}
            alCambiar={(concepto) => setV({ ...v, concepto })}
            problema={ver(v.concepto.trim() ? '' : 'Falta qué seguro es.')}
          />
          <FilaTexto
            nombre="Compañía"
            valor={v.proveedor}
            alCambiar={(proveedor) => setV({ ...v, proveedor })}
          />
          <FilaPlata
            nombre="Costo"
            valor={v.monto}
            alCambiar={(monto) => setV({ ...v, monto })}
            problema={ver(esIlegible(v.monto) ? NO_SE_ENTIENDE : '')}
          />
          <FilaFecha nombre="Desde" valor={v.desde} alCambiar={(desde) => setV({ ...v, desde })} />
          <FilaFecha
            nombre="Hasta"
            valor={v.hasta}
            alCambiar={(hasta) => setV({ ...v, hasta })}
            problema={ver(problemaDeFecha(v.hasta))}
          />
          <FilaLarga nombre="Notas" valor={v.notas} alCambiar={(notas) => setV({ ...v, notas })} />
        </Grupo>
        <Pie texto="Guardar" ocupado={ocupado} />
      </form>
    </Pagina>
  )
}
