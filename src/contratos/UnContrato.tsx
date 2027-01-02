import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import { Confirmar } from '../comun/Confirmar.tsx'
import {
  campos,
  FilaFecha,
  FilaOpciones,
  FilaPlata,
  FilaTexto,
  irAlPrimerProblema,
  Pie,
} from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Renglon, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { Nota } from '../comun/Nota.tsx'
import {
  baja,
  type ContratoVisto,
  confirmarAumento,
  corregirContrato,
  corregirMonto,
  esDeInmobiliaria,
  montoConIcl,
  renovar,
  verContratos,
} from '../dominio/contratos.ts'
import {
  ddmm,
  type Fecha,
  fechaLarga,
  problemaDeFecha,
  sumarMesesFecha,
} from '../dominio/fechas.ts'
import { iclDe, type SerieIcl, traerIcl } from '../dominio/inflacion.ts'
import { estimarSalida, liquidar } from '../dominio/liquidacion.ts'
import { historialDe } from '../dominio/montos.ts'
import { leerPlata, plataEnCampo, plataEntera } from '../dominio/plata.ts'
import { normalizarTelefono, problemaDeTelefono } from '../dominio/telefono.ts'
import { Aviso, type Datos, type Plan, sumar } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { desdeAca, useVolver } from '../navegacion/Volver.tsx'
import { queSigue } from './Contratos.tsx'

type ConDetalle = Plan & { detalle?: string[] }
type FormProps = { c: ContratoVisto; datos: Datos; hoy: Fecha }

/** Cada cosa que se hace con un contrato tiene su dirección: Atrás la cierra. */
export function UnContrato() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const datos = useDatos()
  const hoy = useHoy()
  const c = verContratos(datos, hoy).find((x) => x.id === id)
  if (!c) {
    return (
      <Pagina titulo="Contrato" volver="/contratos">
        <Vacio>Ese contrato ya no está.</Vacio>
      </Pagina>
    )
  }
  const props = { c, datos, hoy }
  switch (params.get('hacer')) {
    case 'aumento':
      return <Aumento {...props} />
    case 'renovar':
      return <Renovar {...props} />
    case 'baja':
      return <SeVa {...props} />
    case 'liquidar':
      return <Liquidar {...props} />
    case 'corregir':
      return <Corregir {...props} />
    case 'monto':
      return <UnMonto {...props} idMonto={params.get('monto')} />
    default:
      return <Ficha {...props} />
  }
}

function Ficha({ c, datos, hoy }: FormProps) {
  const historial = historialDe(datos, c.id)
  const { texto, urge } = queSigue(c, hoy)
  const hacer = (que: string, nombre: string, principal = false) => (
    <Link
      to={`/contratos/${c.id}?hacer=${que}`}
      state={desdeAca}
      className={`${principal ? botones.primary : botones.secondary} pressable`}
    >
      {nombre}
    </Link>
  )
  const faltaLiquidar =
    c.salida !== '' &&
    c.vigente &&
    !esDeInmobiliaria(c) &&
    !(c.liquidada && c.liquidada >= c.salida)
  return (
    <Pagina titulo={c.inquilino} sub={c.unidad} volver="/contratos">
      <div className={libro.pagina}>
        <Grupo>
          <Renglon forma="principal" titulo="Alquiler" cuanto={<Monto centavos={c.monto} />} />
          <Renglon titulo={texto} apagado={!urge} />
          {c.entrada && <Renglon titulo="Entró" cuanto={fechaLarga(c.entrada)} />}
          <Renglon titulo="Teléfono" cuanto={c.telefono || 'Sin cargar'} />
          {!esDeInmobiliaria(c) && (
            <Renglon titulo="Aumentos" cuanto={c.indice ? 'ICL, cada 4 meses' : 'Sin índice'} />
          )}
          {c.liquidada && (
            <Renglon
              titulo="Liquidación de salida"
              cuanto={`Hasta el ${fechaLarga(c.liquidada)}`}
            />
          )}
        </Grupo>
        <div className={libro.botones}>
          {c.tocaAumento && hacer('aumento', 'Confirmar aumento', true)}
          {faltaLiquidar && hacer('liquidar', 'Liquidación de salida', true)}
          {c.puedeRenovar &&
            hacer('renovar', esDeInmobiliaria(c) ? 'Renovar' : 'Postergar la salida')}
          {c.puedeIrse && hacer('baja', 'Se va')}
          {hacer('corregir', 'Corregir')}
        </div>
        <Grupo
          titulo="Historial"
          total={
            <Link
              to={`/contratos/${c.id}?hacer=monto`}
              state={desdeAca}
              className={botones.link}
              style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}
            >
              Agregar
            </Link>
          }
        >
          {[...historial].reverse().map((a, i, lista) => {
            const antes = lista[i + 1]
            const suba = antes ? (a.monto / antes.monto - 1) * 100 : 0
            return (
              <Renglon
                key={a.id}
                titulo={`Desde el ${fechaLarga(a.desde)}`}
                cuanto={<Monto centavos={a.monto} />}
                estado={
                  antes &&
                  `${suba >= 0 ? '+' : '−'}${Math.abs(suba).toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`
                }
                a={{ pathname: `/contratos/${c.id}`, search: `?hacer=monto&monto=${a.id}` }}
              />
            )
          })}
        </Grupo>
      </div>
    </Pagina>
  )
}

/**
 * Lo común de los formularios: se revisa, se muestra qué va a pasar y recién ahí se guarda.
 */
function Formulario({
  c,
  titulo,
  planear,
  valido = () => true,
  accion = 'Seguir',
  peligro = false,
  atencion,
  listo = true,
  children,
}: {
  c: ContratoVisto
  titulo: string
  planear: (datos: Datos) => ConDetalle
  valido?: () => boolean
  accion?: string
  peligro?: boolean
  atencion?: string
  listo?: boolean
  children: ReactNode
}) {
  const datos = useDatos()
  const { guardarConConexion } = useGuardar()
  const volver = useVolver(`/contratos/${c.id}`)
  const [confirma, setConfirma] = useState<ConDetalle>()
  const [problema, setProblema] = useState('')

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!valido()) {
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    try {
      setConfirma(planear(datos))
      setProblema('')
    } catch (error) {
      if (!(error instanceof Aviso)) throw error
      setProblema(error.message)
    }
  }

  return (
    <Pagina titulo={titulo} sub={`${c.inquilino} · ${c.unidad}`} volver={`/contratos/${c.id}`}>
      <form className={campos.form} onSubmit={enviar} onChange={() => setProblema('')} noValidate>
        {children}
        {problema && <Nota mal>{problema}</Nota>}
        <Pie texto={accion} deshabilitado={!listo} />
      </form>
      {confirma && (
        <Confirmar
          titulo={confirma.mensaje}
          detalle={confirma.detalle ?? []}
          atencion={atencion}
          accion="Confirmar"
          peligro={peligro}
          alCerrar={() => setConfirma(undefined)}
          alConfirmar={async () => {
            const plan = await guardarConConexion(planear, { mostrado: confirma })
            if (plan) volver()
            return Boolean(plan)
          }}
        />
      )}
    </Pagina>
  )
}

/** El monto nuevo sale del ICL, y se compara con arquiler.com antes de confirmar. */
function Aumento({ c, datos, hoy }: FormProps) {
  const ultimo = historialDe(datos, c.id).at(-1)
  const [serie, setSerie] = useState<SerieIcl | null>()
  const [escrito, setEscrito] = useState<string>()
  const desde = ultimo?.desde
  const fecha = c.proximo

  useEffect(() => {
    if (!desde || !fecha) return
    let sigue = true
    traerIcl(desde, fecha).then(
      (s) => sigue && setSerie(s),
      () => sigue && setSerie(null),
    )
    return () => {
      sigue = false
    }
  }, [desde, fecha])

  if (!ultimo || !fecha) return <Ficha c={c} datos={datos} hoy={hoy} />
  const a = serie ? iclDe(serie, ultimo.desde) : null
  const b = serie ? iclDe(serie, fecha) : null
  const sugerido =
    a && b ? montoConIcl(ultimo.monto, a.valor, b.valor, datos.config.redondeo) : null
  const texto = escrito ?? (sugerido ? plataEnCampo(sugerido) : '')
  const monto = leerPlata(texto) ?? 0
  return (
    <Formulario
      c={c}
      titulo="Aumento"
      planear={(d) => confirmarAumento(d, c.id, monto, hoy)}
      listo={monto > 0}
    >
      <Grupo
        nota={
          serie === undefined
            ? 'Buscando el ICL en el Banco Central…'
            : !b
              ? 'No se pudo consultar el ICL. Calculalo en arquiler.com y escribí el monto.'
              : b.exacto
                ? 'Calculado con el ICL. Comparalo con arquiler.com antes de confirmar.'
                : `El ICL del ${ddmm(fecha)} todavía no salió: es un estimado con el del ${ddmm(b.fecha)}. Si después da distinto, lo corregís en el historial.`
        }
      >
        <Renglon titulo="Ahora" cuanto={<Monto centavos={ultimo.monto} />} />
        <Renglon titulo="Vale desde" cuanto={fechaLarga(fecha)} />
        {a && b && (
          <Renglon
            titulo="ICL"
            cuanto={`+${((b.valor / a.valor - 1) * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`}
          />
        )}
        <FilaPlata nombre="Alquiler nuevo" valor={texto} alCambiar={setEscrito} />
      </Grupo>
    </Formulario>
  )
}

function Renovar({ c, datos }: FormProps) {
  const ahora = historialDe(datos, c.id).at(-1)?.monto ?? 0
  const [salida, setSalida] = useState(c.salida ? sumarMesesFecha(c.salida, 24) : '')
  const [desde, setDesde] = useState(c.salida)
  const [monto, setMonto] = useState(plataEnCampo(ahora))
  const [reviso, setReviso] = useState(false)
  const nuevo = leerPlata(monto) ?? 0
  const ver = (problema: string) => (reviso ? problema : '')
  return (
    <Formulario
      c={c}
      titulo={esDeInmobiliaria(c) ? 'Renovar' : 'Postergar la salida'}
      planear={(d) => renovar(d, c.id, { salida, desde, monto: nuevo })}
      valido={() => {
        setReviso(true)
        return !problemaDeFecha(salida) && !problemaDeFecha(desde) && nuevo > 0
      }}
      {...(nuevo > 0 &&
        nuevo < ahora && {
          atencion: `El monto baja de ${plataEntera(ahora)} a ${plataEntera(nuevo)}.`,
        })}
    >
      <Grupo>
        <Renglon titulo="Termina ahora" cuanto={fechaLarga(c.salida)} />
        <FilaFecha
          nombre="Nueva fecha de fin"
          valor={salida}
          alCambiar={setSalida}
          problema={ver(problemaDeFecha(salida))}
        />
        <FilaPlata
          nombre="Alquiler"
          valor={monto}
          alCambiar={setMonto}
          problema={ver(nuevo > 0 ? '' : 'Falta el monto.')}
        />
        {nuevo !== ahora && (
          <FilaFecha
            nombre="El monto vale desde"
            valor={desde}
            alCambiar={setDesde}
            problema={ver(problemaDeFecha(desde))}
          />
        )}
      </Grupo>
    </Formulario>
  )
}

function SeVa({ c, hoy }: FormProps) {
  const [salida, setSalida] = useState('')
  const [reviso, setReviso] = useState(false)
  return (
    <Formulario
      c={c}
      titulo="Se va"
      peligro
      planear={(d) => baja(d, c.id, salida, hoy)}
      valido={() => {
        setReviso(true)
        return !problemaDeFecha(salida)
      }}
    >
      <Grupo nota="Después podés cobrarle un estimado de los servicios que todavía no llegaron.">
        <FilaFecha
          nombre="Último día"
          valor={salida}
          alCambiar={setSalida}
          problema={reviso ? problemaDeFecha(salida) : ''}
        />
      </Grupo>
    </Formulario>
  )
}

/** Un estimado de lo que falta llegar, para cobrarlo antes de que se vaya. */
function Liquidar({ c, datos, hoy }: FormProps) {
  const estimado = estimarSalida(datos, c.id, c.salida || hoy)
  const [montos, setMontos] = useState<Record<string, string>>({})
  const servicios = (['Luz', 'Gas', 'Agua'] as const).map((servicio) => {
    const e = estimado.find((x) => x.servicio === servicio)
    const texto = montos[servicio] ?? (e ? plataEnCampo(e.monto) : '')
    return { servicio, e, texto, monto: leerPlata(texto) ?? 0 }
  })
  const total = sumar(servicios, (s) => s.monto)
  return (
    <Formulario
      c={c}
      titulo="Liquidación de salida"
      planear={(d) => ({
        ...liquidar(
          d,
          c.id,
          servicios.map(({ servicio, monto }) => ({ servicio, monto })),
        ),
        detalle: ['Lo que llegue después lo paga la casa, aunque dé distinto.'],
      })}
      listo={total > 0}
    >
      <Grupo
        titulo={`Servicios hasta el ${fechaLarga(c.salida)}`}
        total={<Monto centavos={total} />}
        nota="Es lo que todavía no llegó, según su última boleta. Lo ya cargado se cobra aparte."
      >
        {servicios.map(({ servicio, e, texto }) => (
          <FilaPlata
            key={servicio}
            nombre={servicio}
            valor={texto}
            alCambiar={(nuevo) => setMontos({ ...montos, [servicio]: nuevo })}
            ayuda={e?.explicacion ?? 'Sin boletas suyas para calcular'}
          />
        ))}
      </Grupo>
    </Formulario>
  )
}

function Corregir({ c, datos }: FormProps) {
  const original = datos.contratos.find((x) => x.id === c.id)
  const [v, setV] = useState({
    inquilino: c.inquilino,
    telefono: c.telefono,
    entrada: c.entrada as string,
    salida: c.salida as string,
    indice: (c.indice || 'no') as 'ICL' | 'no',
  })
  const [reviso, setReviso] = useState(false)
  const problemas = {
    inquilino: v.inquilino.trim() ? '' : 'Falta el nombre.',
    telefono: problemaDeTelefono(v.telefono),
    entrada: v.entrada ? problemaDeFecha(v.entrada) : '',
    salida: v.salida ? problemaDeFecha(v.salida) : '',
  }
  const ver = (problema: string) => (reviso ? problema : '')
  return (
    <Formulario
      c={c}
      titulo="Corregir"
      accion="Guardar"
      planear={(d) => {
        const plan = corregirContrato(d, c.id, { ...v, indice: v.indice === 'ICL' ? 'ICL' : '' })
        const otros = plan.cambios.length - 1
        if (!otros) return plan
        const cuantos = `También se actualiza lo pendiente que depende de esto (${otros}).`
        return { ...plan, detalle: [...plan.detalle, cuantos] }
      }}
      valido={() => {
        setReviso(true)
        return !Object.values(problemas).some(Boolean)
      }}
    >
      <Grupo nota="Para que alguien se vaya usá “Se va”: también anula los alquileres que siguen.">
        <FilaTexto
          nombre="Nombre"
          valor={v.inquilino}
          alCambiar={(inquilino) => setV({ ...v, inquilino })}
          problema={ver(problemas.inquilino)}
        />
        <FilaTexto
          nombre="Teléfono"
          type="tel"
          inputMode="tel"
          valor={v.telefono}
          alCambiar={(telefono) => setV({ ...v, telefono })}
          onBlur={() => setV({ ...v, telefono: normalizarTelefono(v.telefono) })}
          problema={ver(problemas.telefono)}
        />
        <FilaFecha
          nombre="Entró"
          valor={v.entrada}
          alCambiar={(entrada) => setV({ ...v, entrada })}
          problema={ver(problemas.entrada)}
        />
        {original?.salida && (
          <FilaFecha
            nombre="Último día"
            valor={v.salida}
            alCambiar={(salida) => setV({ ...v, salida })}
            problema={ver(problemas.salida)}
          />
        )}
        {!esDeInmobiliaria(c) && (
          <FilaOpciones
            nombre="Aumentos"
            opciones={[
              ['ICL', 'Por ICL'],
              ['no', 'Sin índice'],
            ]}
            valor={v.indice}
            alCambiar={(indice) => setV({ ...v, indice })}
          />
        )}
      </Grupo>
    </Formulario>
  )
}

function UnMonto({ c, datos, hoy, idMonto }: FormProps & { idMonto: string | null }) {
  const actual = historialDe(datos, c.id).find((a) => a.id === idMonto)
  const [desde, setDesde] = useState(actual?.desde ?? hoy)
  const [monto, setMonto] = useState(actual ? plataEnCampo(actual.monto) : '')
  const [reviso, setReviso] = useState(false)
  const [borra, setBorra] = useState(false)
  const { guardarConConexion } = useGuardar()
  const volver = useVolver(`/contratos/${c.id}`)
  const nuevo = leerPlata(monto) ?? 0
  return (
    <Formulario
      c={c}
      titulo={actual ? 'Corregir un alquiler' : 'Agregar un alquiler'}
      accion="Guardar"
      planear={(d) => {
        const plan = corregirMonto(d, c.id, {
          desde,
          monto: nuevo,
          ...(actual && { id: actual.id }),
        })
        const otros = plan.cambios.length - 1
        return {
          ...plan,
          detalle: [
            `${plataEntera(nuevo)} desde el ${fechaLarga(desde)}`,
            ...(otros ? [`Cambia también lo que está pendiente de cobrar (${otros}).`] : []),
          ],
        }
      }}
      valido={() => {
        setReviso(true)
        return !problemaDeFecha(desde) && nuevo > 0
      }}
    >
      <Grupo nota="Lo que ya se cobró no cambia.">
        <FilaPlata
          nombre="Alquiler"
          valor={monto}
          alCambiar={setMonto}
          problema={reviso && !nuevo ? 'Falta el monto.' : ''}
        />
        <FilaFecha
          nombre="Desde el"
          valor={desde}
          alCambiar={setDesde}
          problema={reviso ? problemaDeFecha(desde) : ''}
        />
      </Grupo>
      {actual && historialDe(datos, c.id).length > 1 && (
        <button type="button" className={botones.danger} onClick={() => setBorra(true)}>
          Borrar este alquiler
        </button>
      )}
      {borra && actual && (
        <Confirmar
          titulo={`Borrar ${plataEntera(actual.monto)} desde el ${fechaLarga(actual.desde)}`}
          detalle={['Lo pendiente vuelve al monto anterior.']}
          accion="Borrar"
          peligro
          alCerrar={() => setBorra(false)}
          alConfirmar={async () => {
            const plan = await guardarConConexion((d) =>
              corregirMonto(d, c.id, { id: actual.id, borrar: true }),
            )
            if (plan) volver()
            return Boolean(plan)
          }}
        />
      )}
    </Formulario>
  )
}
