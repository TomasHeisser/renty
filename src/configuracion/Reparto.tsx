import { type FormEvent, useState } from 'react'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import { campos, FilaFecha, FilaTexto, irAlPrimerProblema, Pie } from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo } from '../comun/libro.tsx'
import { type CambioDeRegla, CONCEPTOS_GAS, guardarReglas } from '../dominio/ajustes.ts'
import { mesDe, primerDia, problemaDeFecha } from '../dominio/fechas.ts'
import { valorDeRegla } from '../dominio/reparto.ts'
import { CASA, type ConceptoRegla, DEPTOS, type Regla, UNIDADES_GAS } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useVolver } from '../navegacion/Volver.tsx'

type Campo = { servicio: Regla['servicio']; unidad: string; concepto: ConceptoRegla }
const clave = (c: Campo) => `${c.servicio}|${c.unidad}|${c.concepto}`
const enNumero = (texto: string) => (texto.trim() ? Number(texto.replace(',', '.')) : Number.NaN)

/** Cuánto pesa cada unidad. Se cambia desde una fecha: las boletas de antes no se recalculan. */
export function Reparto() {
  const datos = useDatos()
  const hoy = useHoy()
  const { guardarConConexion } = useGuardar()
  const volver = useVolver('/configuracion')
  const [desde, setDesde] = useState(primerDia(mesDe(hoy)))
  const [escrito, setEscrito] = useState<Record<string, string>>({})
  const [reviso, setReviso] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  const porcentaje = (c: Campo) => c.concepto.startsWith('%') || c.concepto.startsWith('Parte')
  const deAhora = (c: Campo) =>
    valorDeRegla(datos.reglas, c.servicio, c.unidad, c.concepto, hoy) * (porcentaje(c) ? 100 : 1)
  const texto = (c: Campo) => escrito[clave(c)] ?? String(deAhora(c)).replace('.', ',')
  const cambios = Object.keys(escrito).length > 0
  const malo = (c: Campo) => {
    const n = enNumero(texto(c))
    return !(n >= 0 && n <= 100)
  }

  const gas: Campo[] = UNIDADES_GAS.flatMap((unidad) =>
    CONCEPTOS_GAS.filter(({ concepto }) => concepto !== 'Calefactor' || unidad === CASA).map(
      ({ concepto }) => ({ servicio: 'Gas' as const, unidad, concepto }),
    ),
  )
  const agua: Campo[] = DEPTOS.map((unidad) => ({
    servicio: 'Agua' as const,
    unidad,
    concepto: '% por depto ocupado' as const,
  }))

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setReviso(true)
    if (problemaDeFecha(desde) || [...gas, ...agua].some(malo)) {
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    const nuevas: CambioDeRegla[] = [...gas, ...agua]
      .filter((c) => escrito[clave(c)] !== undefined)
      .map((c) => ({ ...c, valor: enNumero(texto(c)) / (porcentaje(c) ? 100 : 1) }))
    setOcupado(true)
    const plan = await guardarConConexion((d) => guardarReglas(d, desde, nuevas))
    setOcupado(false)
    if (plan) volver()
  }

  const fila = (c: Campo, nombre: string) => (
    <FilaTexto
      key={clave(c)}
      nombre={nombre}
      inputMode="decimal"
      valor={texto(c)}
      alCambiar={(valor) => setEscrito({ ...escrito, [clave(c)]: valor.replace(/[^\d.,]/g, '') })}
      problema={reviso && malo(c) ? 'Un número de 0 a 100.' : ''}
    />
  )

  return (
    <Pagina titulo="Gas y agua" volver="/configuracion">
      <form className={campos.form} onSubmit={enviar} noValidate>
        {UNIDADES_GAS.map((unidad) => (
          <Grupo key={unidad} titulo={`Gas · ${unidad}`}>
            {gas
              .filter((c) => c.unidad === unidad)
              .map((c) =>
                fila(c, CONCEPTOS_GAS.find((x) => x.concepto === c.concepto)?.nombre ?? c.concepto),
              )}
          </Grupo>
        ))}
        <Grupo titulo="Agua, % si está ocupado" nota="El resto lo paga la casa.">
          {agua.map((c) => fila(c, c.unidad))}
        </Grupo>
        {cambios && (
          <>
            <Grupo nota="Vale para el consumo desde ese día. Las boletas de antes no cambian.">
              <FilaFecha
                nombre="Vale desde"
                valor={desde}
                alCambiar={setDesde}
                problema={reviso ? problemaDeFecha(desde) : ''}
              />
            </Grupo>
            <Pie texto="Guardar" ocupado={ocupado} />
          </>
        )}
      </form>
    </Pagina>
  )
}
