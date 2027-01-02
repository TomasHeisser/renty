import { type FormEvent, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import { campos, irAlPrimerProblema, MontoPrincipal, Pie } from '../comun/campos.tsx'
import { marcarCargado } from '../comun/cargado.ts'
import { useHoy } from '../comun/dia.ts'
import {
  Frase,
  HuecoElegir,
  HuecoFecha,
  HuecoTexto,
  ProblemaDe,
  Texto,
  useHuecos,
} from '../comun/Frase.tsx'
import { Grupo } from '../comun/libro.tsx'
import { useBorrador } from '../comun/useBorrador.ts'
import { cargar } from '../dominio/cobros.ts'
import { mesDe, nombreCorto, problemaDeFecha } from '../dominio/fechas.ts'
import { leerPlata } from '../dominio/plata.ts'
import { categoriasDe, sugerirCategoria, sugerirUnidad } from '../dominio/sugerencias.ts'
import { type CuentaReal, type Datos, FAMILIA } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useVolver } from '../navegacion/Volver.tsx'
import { Lugar, useAvisoDeFecha } from './Lugar.tsx'
import { Tareas } from './Tareas.tsx'

/** Lo que más se repite: con un toque queda todo puesto menos el monto. */
const ATAJOS = [
  { nombre: 'Nafta', categoria: 'Auto' },
  { nombre: 'Súper', categoria: FAMILIA },
  { nombre: 'Tasa urbana', categoria: 'Tasa urbana' },
]
export const CUENTAS = [
  ['Banco', 'Banco'],
  ['Efectivo', 'Efectivo'],
] as const

export function Cargar() {
  const [params] = useSearchParams()
  const { key } = useLocation()
  const esIngreso = params.get('tipo') === 'ingreso'
  return (
    <Formulario
      key={`${esIngreso}-${params.get('categoria') ?? ''}-${key}`}
      esIngreso={esIngreso}
      categoria={params.get('categoria') ?? ''}
    />
  )
}

/** Para el súper se usa la categoría de la última vez: no siempre es la misma. */
function categoriaDelAtajo(datos: Datos, atajo: (typeof ATAJOS)[number]) {
  const validas = categoriasDe(datos, 'Gasto').map((c) => c.nombre)
  const sugerida = sugerirCategoria(datos, atajo.nombre)
  return sugerida ?? (validas.includes(atajo.categoria) ? atajo.categoria : '')
}

function Formulario({ esIngreso, categoria }: { esIngreso: boolean; categoria: string }) {
  const datos = useDatos()
  const hoy = useHoy()
  const { guardar } = useGuardar()
  const volver = useVolver('/')
  const tipo = esIngreso ? 'Ingreso' : 'Gasto'
  const todas = categoriasDe(datos, tipo).map((c) => c.nombre)
  const pedida = todas.includes(categoria) ? categoria : ''
  const inicial = {
    monto: '',
    concepto: pedida === 'Tasa urbana' ? `Tasa urbana ${nombreCorto(mesDe(hoy))}` : '',
    // Vacías siguen a la sugerencia. Lo que se elige queda.
    categoria: pedida || (esIngreso ? 'Otros ingresos' : ''),
    unidad: '',
    cuenta: 'Banco' as CuentaReal,
    fecha: '',
  }
  const {
    valores: v,
    poner,
    terminar,
  } = useBorrador(
    `cargar:${tipo}:${pedida}`,
    inicial,
    esIngreso ? 'el ingreso nuevo' : 'el gasto nuevo',
  )
  const [reviso, setReviso] = useState(false)
  const [enCerrado, setEnCerrado] = useState(false)
  const enviado = useRef<object>(undefined)

  const sugerida = esIngreso ? null : sugerirCategoria(datos, v.concepto)
  const laCategoria = v.categoria || sugerida || ''
  const laUnidad = v.unidad || (laCategoria ? sugerirUnidad(datos, laCategoria) : '')
  // Sin tocarla es hoy, aunque la app haya quedado abierta de un día para el otro.
  const laFecha = v.fecha || hoy
  const avisoFecha = useAvisoDeFecha(laFecha)
  const monto = leerPlata(v.monto)
  const problemas = {
    monto: monto ? '' : 'Falta el monto.',
    concepto: v.concepto.trim() ? '' : 'Falta qué fue.',
    categoria: laCategoria ? '' : 'Falta la categoría.',
    fecha: problemaDeFecha(laFecha),
  }
  const mal = Object.values(problemas).some(Boolean)

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (mal) {
      setReviso(true)
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    // Dos toques en el mismo instante son uno solo.
    if (enviado.current === v) return
    const plan = guardar((d) =>
      cargar(d, {
        tipo,
        monto: monto ?? 0,
        concepto: v.concepto,
        categoria: laCategoria,
        unidad: laUnidad,
        cuenta: v.cuenta,
        fecha: laFecha,
        permitirCerrado: enCerrado,
      }),
    )
    if (!plan) return
    enviado.current = v
    marcarCargado()
    terminar()
    volver()
  }

  const huecos = useHuecos('concepto', 'categoria', 'unidad', 'fecha', 'cuenta')
  return (
    <Pagina titulo={esIngreso ? 'Ingreso nuevo' : 'Gasto nuevo'} volver="/" esTarea>
      <form className={campos.form} onSubmit={enviar} noValidate>
        <Tareas actual={esIngreso ? 'ingreso' : 'gasto'} />
        <MontoPrincipal
          autoFocus
          valor={v.monto}
          alCambiar={(valor) => poner({ monto: valor })}
          problema={reviso ? problemas.monto : ''}
        />
        {!esIngreso && (
          <div className={campos.atajos}>
            {ATAJOS.map((atajo) => {
              const texto =
                atajo.nombre === 'Tasa urbana'
                  ? `Tasa urbana ${nombreCorto(mesDe(hoy))}`
                  : atajo.nombre
              return (
                <button
                  key={atajo.nombre}
                  type="button"
                  className={campos.atajo}
                  aria-pressed={v.concepto === texto}
                  onClick={() =>
                    poner({
                      concepto: texto,
                      categoria: categoriaDelAtajo(datos, atajo),
                      unidad: '',
                      cuenta: 'Banco',
                    })
                  }
                >
                  {atajo.nombre}
                </button>
              )
            })}
          </div>
        )}
        <Grupo>
          <Frase ayuda={avisoFecha}>
            <Texto>
              Fue{' '}
              <HuecoTexto
                id={huecos.concepto}
                nombre="Qué fue"
                valor={v.concepto}
                alCambiar={(concepto) => poner({ concepto })}
                placeholder={esIngreso ? 'Una venta' : 'Pintura'}
                autoCapitalize="sentences"
                problema={reviso ? problemas.concepto : ''}
              />
              , de{' '}
              <HuecoElegir
                id={huecos.categoria}
                nombre="Categoría"
                valor={laCategoria}
                alCambiar={(nueva) => poner({ categoria: nueva })}
                opciones={[
                  ...(laCategoria ? [] : [['', 'elegir categoría'] as const]),
                  ...todas.map((c) => [c, c] as const),
                ]}
                problema={reviso ? problemas.categoria : ''}
              />
              , para{' '}
              <HuecoElegir
                id={huecos.unidad}
                nombre="Unidad"
                valor={laUnidad}
                alCambiar={(unidad) => poner({ unidad })}
                opciones={[
                  ...(laUnidad ? [] : [['', 'la unidad según la categoría'] as const]),
                  ...datos.config.unidades.map((u) => [u.nombre, u.nombre] as const),
                ]}
              />
              , el{' '}
              <HuecoFecha
                id={huecos.fecha}
                nombre="Fecha"
                valor={laFecha}
                alCambiar={(fecha) => poner({ fecha })}
                problema={reviso ? problemas.fecha : ''}
              />
              {esIngreso ? ', y entró por ' : ', pagado con '}
              <HuecoElegir
                id={huecos.cuenta}
                nombre={esIngreso ? 'Entró por' : 'Pagado con'}
                valor={v.cuenta}
                alCambiar={(cuenta) => poner({ cuenta: cuenta as typeof v.cuenta })}
                opciones={CUENTAS.map(([cuenta]) => [cuenta, cuenta.toLowerCase()] as const)}
              />
              .
            </Texto>
            <ProblemaDe id={huecos.concepto}>{reviso && problemas.concepto}</ProblemaDe>
            <ProblemaDe id={huecos.categoria}>{reviso && problemas.categoria}</ProblemaDe>
            <ProblemaDe id={huecos.unidad} />
            <ProblemaDe id={huecos.fecha}>{reviso && problemas.fecha}</ProblemaDe>
            <ProblemaDe id={huecos.cuenta} />
          </Frase>
        </Grupo>
        <Lugar fecha={laFecha} enCerrado={enCerrado} alCambiar={setEnCerrado} />
        <Pie texto={esIngreso ? 'Guardar ingreso' : 'Guardar gasto'} />
      </form>
    </Pagina>
  )
}
