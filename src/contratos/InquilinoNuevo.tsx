import { type FormEvent, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import { Confirmar } from '../comun/Confirmar.tsx'
import {
  campos,
  FilaElegir,
  FilaFecha,
  FilaOpciones,
  FilaPlata,
  FilaTexto,
  irAlPrimerProblema,
  Pie,
} from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo } from '../comun/libro.tsx'
import { Nota } from '../comun/Nota.tsx'
import { useBorrador } from '../comun/useBorrador.ts'
import { alta, type PedidoAlta, seAlquila, vacias } from '../dominio/contratos.ts'
import { problemaDeFecha } from '../dominio/fechas.ts'
import { leerPlata } from '../dominio/plata.ts'
import { normalizarTelefono, problemaDeTelefono } from '../dominio/telefono.ts'
import { Aviso, DEPTOS, LOCALES } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useVolver } from '../navegacion/Volver.tsx'

export function InquilinoNuevo() {
  const datos = useDatos()
  const hoy = useHoy()
  const [params] = useSearchParams()
  const { guardarConConexion } = useGuardar()
  const volver = useVolver('/contratos')
  const unidades = datos.config.unidades.map((u) => u.nombre).filter(seAlquila)
  const pedida = params.get('unidad') ?? vacias(datos, hoy)[0]?.unidad ?? ''
  const inicial = {
    unidad: unidades.includes(pedida) ? pedida : '',
    inquilino: '',
    telefono: '',
    entrada: hoy,
    monto: '',
    indice: 'ICL' as 'ICL' | 'no',
    personas: '1',
    primero: 'entero' as 'entero' | 'medio',
  }
  const { valores: v, poner, terminar } = useBorrador('alta', inicial, 'el inquilino nuevo')
  const [reviso, setReviso] = useState(false)
  const [confirma, setConfirma] = useState<ReturnType<typeof alta>>()
  const [noSePuede, setNoSePuede] = useState('')

  const problemas = {
    unidad: v.unidad ? '' : 'Elegí la unidad.',
    inquilino: v.inquilino.trim() ? '' : 'Falta el nombre.',
    telefono: problemaDeTelefono(v.telefono),
    entrada: problemaDeFecha(v.entrada),
    monto: leerPlata(v.monto) ? '' : 'Falta el monto.',
  }
  const pedido: PedidoAlta = {
    unidad: v.unidad,
    inquilino: v.inquilino,
    telefono: v.telefono,
    entrada: v.entrada,
    monto: leerPlata(v.monto) ?? 0,
    indice: v.indice === 'ICL' && v.unidad !== LOCALES ? 'ICL' : '',
    personas: Number(v.personas),
    medioMes: v.primero === 'medio',
  }
  const cambiar = (nuevos: Partial<typeof inicial>) => {
    setNoSePuede('')
    poner(nuevos)
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setReviso(true)
    if (Object.values(problemas).some(Boolean)) {
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    try {
      setConfirma(alta(datos, pedido))
      setNoSePuede('')
    } catch (error) {
      if (!(error instanceof Aviso)) throw error
      setNoSePuede(error.message)
    }
  }

  return (
    <Pagina titulo="Nuevo inquilino" volver="/contratos">
      <form className={campos.form} onSubmit={enviar} noValidate>
        <Grupo>
          <FilaElegir
            nombre="Unidad"
            valor={v.unidad}
            alCambiar={(unidad) => cambiar({ unidad })}
            opciones={[
              ...(v.unidad ? [] : [['', 'Elegir'] as const]),
              ...unidades.map((u) => [u, u] as const),
            ]}
            problema={reviso ? problemas.unidad : ''}
          />
          <FilaTexto
            nombre="Nombre"
            valor={v.inquilino}
            alCambiar={(inquilino) => cambiar({ inquilino })}
            autoCapitalize="words"
            placeholder="Quién entra"
            problema={reviso ? problemas.inquilino : ''}
          />
          <FilaTexto
            nombre="Teléfono"
            type="tel"
            inputMode="tel"
            valor={v.telefono}
            alCambiar={(telefono) => cambiar({ telefono })}
            onBlur={() => poner({ telefono: normalizarTelefono(v.telefono) })}
            placeholder="Con característica"
            problema={reviso ? problemas.telefono : ''}
          />
        </Grupo>
        <Grupo titulo="Alquiler">
          <FilaFecha
            nombre="Entra el"
            valor={v.entrada}
            alCambiar={(entrada) => cambiar({ entrada })}
            problema={reviso ? problemas.entrada : ''}
          />
          <FilaPlata
            nombre="Por mes"
            valor={v.monto}
            alCambiar={(monto) => cambiar({ monto })}
            problema={reviso ? problemas.monto : ''}
          />
          <FilaOpciones
            nombre="Primer alquiler"
            opciones={[
              ['entero', 'Mes entero'],
              ['medio', 'Medio mes'],
            ]}
            valor={v.primero}
            alCambiar={(primero) => cambiar({ primero })}
          />
          {v.unidad !== LOCALES && (
            <FilaOpciones
              nombre="Aumentos"
              opciones={[
                ['ICL', 'Por ICL'],
                ['no', 'Sin índice'],
              ]}
              valor={v.indice}
              alCambiar={(indice) => cambiar({ indice })}
            />
          )}
          {(DEPTOS as readonly string[]).includes(v.unidad) && (
            <FilaElegir
              nombre="Cuántos viven"
              valor={v.personas}
              alCambiar={(personas) => cambiar({ personas })}
              opciones={[1, 2, 3, 4, 5, 6].map((n) => [String(n), String(n)])}
            />
          )}
        </Grupo>
        {noSePuede && <Nota mal>{noSePuede}</Nota>}
        <Pie texto="Seguir" />
      </form>
      {confirma && (
        <Confirmar
          titulo={`${confirma.mensaje}`}
          detalle={confirma.detalle}
          accion="Confirmar"
          alCerrar={() => setConfirma(undefined)}
          alConfirmar={async () => {
            const plan = await guardarConConexion((d) => alta(d, pedido), { mostrado: confirma })
            if (!plan) return false
            terminar()
            volver()
            return true
          }}
        />
      )}
    </Pagina>
  )
}
