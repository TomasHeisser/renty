import { IconArrowBackUp, IconArrowDown, IconArrowUp, IconChevronDown } from '@tabler/icons-react'
import { type ReactNode, useEffect, useMemo } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { seDeshace } from '../almacen/almacen.ts'
import { useDatos, useFoto, useGuardar } from '../almacen/contexto.tsx'
import { Buscar, Opciones } from '../comun/campos.tsx'
import { useHoy, useMes } from '../comun/dia.ts'
import { IconoCategoria } from '../comun/Icono.tsx'
import { Grupo, libro, Renglon, type Tono, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import {
  ddmm,
  type Fecha,
  type Mes,
  mayuscula,
  mesDe,
  nombreCorto,
  nombreDia,
  nombreMes,
} from '../dominio/fechas.ts'
import {
  buscarEnTodo,
  COLUMNAS,
  type Columna,
  type Filtros,
  type Item,
  movimientosDelMes,
  ORDEN_COMUN,
  type Orden,
} from '../dominio/lista.ts'
import { plural } from '../dominio/textos.ts'
import { type Datos, sumar } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useFila, usePanel } from '../navegacion/panel.ts'
import { MesElegido } from '../navegacion/SelectorMes.tsx'
import { useAncho } from '../navegacion/useAncho.ts'
import { desdeAca } from '../navegacion/Volver.tsx'
import styles from './Movimientos.module.css'

const VER = [
  ['', 'Todos'],
  ['pendientes', 'Pendientes'],
  ['ingresos', 'Ingresos'],
  ['gastos', 'Gastos'],
] as const

const ORDENES: [string, string][] = [
  ['fecha-desc', 'Más nuevo'],
  ['fecha-asc', 'Más viejo'],
  ['monto-desc', 'Mayor monto'],
  ['monto-asc', 'Menor monto'],
  ['concepto-asc', 'Por nombre'],
  ['unidad-asc', 'Por unidad'],
]

const FILTROS = ['q', 'ver', 'unidad', 'persona', 'categoria', 'orden']

/** Los filtros viven en la dirección: Volver los deja como estaban. */
function useFiltros() {
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const leer = (nombre: string) => params.get(nombre) ?? ''
  const [columna = '', hacia = ''] = leer('orden').split('-')
  const orden: Orden = COLUMNAS.includes(columna as Columna)
    ? { columna: columna as Columna, hacia: hacia === 'asc' ? 'asc' : 'desc' }
    : ORDEN_COMUN
  const filtros: Filtros = {
    texto: leer('q'),
    ver: leer('ver') as NonNullable<Filtros['ver']>,
    unidad: leer('unidad'),
    persona: leer('persona'),
    categoria: leer('categoria'),
  }
  function poner(cambios: Record<string, string>) {
    const nuevos = new URLSearchParams(params)
    for (const [nombre, valor] of Object.entries(cambios)) {
      if (valor) nuevos.set(nombre, valor)
      else nuevos.delete(nombre)
    }
    setParams(nuevos, { replace: true, state })
  }
  return {
    filtros,
    orden,
    poner,
    hay: FILTROS.some((nombre) => params.has(nombre)),
    limpiar: () => setParams({}, { replace: true, state }),
  }
}

export function Movimientos() {
  const datos = useDatos()
  const hoy = useHoy()
  const mes = useMes()
  const enAncho = useAncho()
  const { filtros, orden, poner, hay, limpiar } = useFiltros()
  const { state } = useLocation()
  const buscando = Boolean(filtros.texto?.trim())

  // La tecla / lleva a buscar desde cualquier pantalla.
  useEffect(() => {
    if (state?.buscar) document.querySelector<HTMLElement>('input[type="search"]')?.focus()
  }, [state])

  const personas = useMemo(
    () =>
      [...new Set(datos.movimientos.map((m) => m.persona).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [datos.movimientos],
  )
  const categorias = useMemo(
    () =>
      [...new Set(datos.movimientos.map((m) => m.categoria))].sort((a, b) => a.localeCompare(b)),
    [datos.movimientos],
  )

  return (
    <Pagina titulo="Movimientos" cabeza={<MesElegido />}>
      <div className={`${libro.pagina} ${styles.pagina}`}>
        <div className={styles.herramientas}>
          <Buscar
            nombre="Buscar en todos los meses"
            valor={filtros.texto ?? ''}
            alCambiar={(q) => poner({ q })}
          />
          <div className={styles.ver}>
            <Opciones
              nombre="Qué ver"
              opciones={VER}
              valor={filtros.ver ?? ''}
              alCambiar={(ver) => poner({ ver })}
            />
          </div>
          <div className={styles.elegir}>
            <Elegir
              nombre="Unidad"
              valor={filtros.unidad ?? ''}
              opciones={datos.config.unidades.map((u) => u.nombre)}
              alCambiar={(unidad) => poner({ unidad })}
            />
            <Elegir
              nombre="Persona"
              valor={filtros.persona ?? ''}
              opciones={personas}
              alCambiar={(persona) => poner({ persona })}
            />
            {(enAncho || filtros.categoria) && (
              <Elegir
                nombre="Categoría"
                valor={filtros.categoria ?? ''}
                opciones={categorias}
                alCambiar={(categoria) => poner({ categoria })}
              />
            )}
            {!enAncho && !buscando && (
              <Elegir
                nombre="Ordenar por"
                valor={`${orden.columna}-${orden.hacia}`}
                opciones={ORDENES}
                alCambiar={(nuevo) => poner({ orden: nuevo === 'fecha-desc' ? '' : nuevo })}
                fijo
              />
            )}
          </div>
          <div className={styles.acciones}>
            <DeshacerLoUltimo />
            {hay && (
              <button type="button" className={styles.limpiar} onClick={limpiar}>
                Ver todo
              </button>
            )}
          </div>
        </div>
        {buscando ? (
          <Encontrados datos={datos} filtros={filtros} hoy={hoy} />
        ) : (
          <DelMes
            datos={datos}
            mes={mes}
            hoy={hoy}
            filtros={filtros}
            orden={orden}
            hay={hay}
            alOrdenar={(nuevo) => poner({ orden: nuevo })}
          />
        )}
      </div>
    </Pagina>
  )
}

function DeshacerLoUltimo() {
  const { ultima } = useFoto()
  const { deshacer } = useGuardar()
  useHoy()
  if (!ultima || !seDeshace(ultima)) return null
  return (
    <button type="button" className={styles.deshacer} onClick={() => deshacer(ultima)}>
      <IconArrowBackUp aria-hidden="true" size={16} />
      <span>Deshacer: {ultima.mensaje}</span>
    </button>
  )
}

function Elegir({
  nombre,
  valor,
  opciones,
  alCambiar,
  fijo,
}: {
  nombre: string
  valor: string
  opciones: (string | [string, string])[]
  alCambiar: (valor: string) => void
  /** Siempre hay algo elegido. */
  fijo?: boolean
}) {
  const pares = opciones.map((o) => (typeof o === 'string' ? ([o, o] as const) : o))
  const texto = pares.find(([v]) => v === valor)?.[1]
  return (
    <label className={styles.elige} data-puesto={(!fijo && valor !== '') || undefined}>
      <span aria-hidden="true">{texto ?? nombre}</span>
      <IconChevronDown aria-hidden="true" size={16} />
      <select
        aria-label={nombre}
        value={valor}
        onChange={(evento) => alCambiar(evento.target.value)}
      >
        {!fijo && <option value="">{nombre}: todas</option>}
        {pares.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  )
}

type DelMesProps = {
  datos: Datos
  mes: Mes
  hoy: Fecha
  filtros: Filtros
  orden: Orden
  hay: boolean
  alOrdenar: (orden: string) => void
}

function DelMes({ datos, mes, hoy, filtros, orden, hay, alOrdenar }: DelMesProps) {
  const enAncho = useAncho()
  const { atrasados, delMes } = useMemo(
    () => movimientosDelMes(datos, mes, hoy, filtros, orden),
    [datos, mes, hoy, filtros, orden],
  )
  if (atrasados.length + delMes.length === 0) {
    return (
      <Vacio>
        {hay ? 'Nada coincide con lo elegido.' : `Todavía no hay nada en ${nombreMes(mes)}.`}
      </Vacio>
    )
  }
  if (enAncho) {
    return (
      <Tabla orden={orden} alOrdenar={alOrdenar}>
        {atrasados.length > 0 && (
          <>
            <Titulo texto="De meses anteriores" total={sumar(atrasados, conSigno)} rojo />
            <Filas items={atrasados} />
            {delMes.length > 0 && <Titulo texto={`De ${nombreCorto(mes)}`} />}
          </>
        )}
        <Filas items={delMes} />
      </Tabla>
    )
  }
  return (
    <>
      {atrasados.length > 0 && (
        <Grupo
          titulo={<span className={libro.rojo}>De meses anteriores</span>}
          total={<Monto centavos={sumar(atrasados, (i) => i.monto)} />}
          tono="rojo"
        >
          {atrasados.map((i) => (
            <Fila key={i.id} item={i} conFecha />
          ))}
        </Grupo>
      )}
      {orden.columna === 'fecha' ? (
        <PorDia items={delMes} mes={mes} />
      ) : (
        delMes.length > 0 && (
          <Grupo titulo={`De ${nombreCorto(mes)}`}>
            {delMes.map((i) => (
              <Fila key={i.id} item={i} conFecha />
            ))}
          </Grupo>
        )
      )}
    </>
  )
}

const conSigno = (i: Item) => (i.m.tipo === 'Ingreso' ? i.monto : -i.monto)

/** `Lunes 21`, y con el mes si es de otro. */
const tituloDia = (fecha: Fecha, mes: Mes) =>
  mayuscula(nombreDia(fecha)) + (mesDe(fecha) === mes ? '' : ` de ${nombreCorto(mesDe(fecha))}`)

function PorDia({ items, mes }: { items: Item[]; mes: Mes }) {
  const dias: { fecha: Fecha; items: Item[] }[] = []
  for (const item of items) {
    const ultimo = dias.at(-1)
    if (ultimo?.fecha === item.m.fecha) ultimo.items.push(item)
    else dias.push({ fecha: item.m.fecha, items: [item] })
  }
  return (
    <div className={styles.dias}>
      {dias.map((dia, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: un mismo día puede aparecer dos veces, por Alquiler propio.
        <section key={`${dia.fecha}-${i}`}>
          <h2 className={styles.dia}>{tituloDia(dia.fecha, mes)}</h2>
          <div className={libro.hoja}>
            {dia.items.map((item) => (
              <Fila key={item.id} item={item} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

const TONOS: Partial<Record<Item['estado'], Tono>> = {
  Debe: 'rojo',
  Vencido: 'rojo',
  Parcial: 'naranja',
}
/** Lo ya cobrado o pagado no dice nada: solo se marca lo que falta. */
export const estadoVisible = (i: Item) =>
  i.estado === 'Cobrado' || i.estado === 'Pagado' ? undefined : i.estado

export function Fila({ item, conFecha }: { item: Item; conFecha?: boolean }) {
  const { m, titulo, detalle, partes, estado } = item
  const estadoTexto = estadoVisible(item)
  const sub = [
    conFecha && ddmm(m.diaReal ?? m.fecha),
    m.unidad,
    m.persona,
    detalle,
    partes.length > 1 && !item.estado.startsWith('Par') && `pagado en ${partes.length} partes`,
    m.cuenta === 'Efectivo' && 'efectivo',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Renglon
      icono={<IconoCategoria de={m.categoria} concepto={titulo} />}
      titulo={titulo}
      sub={sub}
      cuanto={<Monto centavos={item.monto} {...(m.tipo === 'Gasto' && { signo: 'gasto' })} />}
      tono={m.tipo === 'Gasto' ? undefined : estado === 'Cobrado' ? 'verde' : TONOS[estado]}
      estado={
        estado === 'Parcial' ? (
          <>
            de <Monto centavos={item.total} />
          </>
        ) : (
          estadoTexto
        )
      }
      tonoEstado={TONOS[estado]}
      tachado={estado === 'Anulado'}
      a={`/movimientos/${m.id}`}
    />
  )
}

// La tabla de la computadora ---------------------------------------------------------------------

const NOMBRES: Record<Columna, string> = {
  fecha: 'Fecha',
  concepto: 'Qué',
  unidad: 'Unidad',
  persona: 'Persona',
  cuenta: 'Cuenta',
  estado: 'Estado',
  monto: 'Monto',
}

function Tabla({
  orden,
  alOrdenar,
  children,
}: {
  orden: Orden
  alOrdenar: (orden: string) => void
  children: ReactNode
}) {
  return (
    <table className={`${libro.tabla} ${libro.hoja} ${styles.tabla}`}>
      <thead>
        <tr>
          {COLUMNAS.map((columna) => {
            const elegida = orden.columna === columna
            // Las fechas y los montos empiezan por lo más nuevo o lo más grande.
            const primero = columna === 'fecha' || columna === 'monto' ? 'desc' : 'asc'
            const hacia = elegida ? (orden.hacia === 'asc' ? 'desc' : 'asc') : primero
            const nuevo = `${columna}-${hacia}`
            return (
              <th
                key={columna}
                scope="col"
                data-columna={columna}
                className={columna === 'monto' ? libro.numero : undefined}
                aria-sort={
                  elegida ? (orden.hacia === 'asc' ? 'ascending' : 'descending') : undefined
                }
              >
                <button
                  type="button"
                  className={styles.ordenar}
                  onClick={() => alOrdenar(nuevo === 'fecha-desc' ? '' : nuevo)}
                >
                  {NOMBRES[columna]}
                  {elegida &&
                    (orden.hacia === 'asc' ? (
                      <IconArrowUp aria-hidden="true" size={14} />
                    ) : (
                      <IconArrowDown aria-hidden="true" size={14} />
                    ))}
                </button>
              </th>
            )
          })}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

const Titulo = ({ texto, total, rojo }: { texto: string; total?: number; rojo?: boolean }) => (
  <tr className={styles.titulo}>
    <th scope="rowgroup" colSpan={2}>
      <span className={rojo ? libro.rojo : undefined}>{texto}</span>
    </th>
    {(['unidad', 'persona', 'cuenta', 'estado'] as const).map((columna) => (
      <td key={columna} data-columna={columna} />
    ))}
    <td className={libro.numero}>
      {total !== undefined && (
        <span className={rojo ? libro.rojo : undefined}>
          <Monto centavos={total} />
        </span>
      )}
    </td>
  </tr>
)

const Filas = ({ items }: { items: Item[] }) =>
  items.map((item, i) => (
    <FilaTabla key={item.id} item={item} mismoDia={items[i - 1]?.m.fecha === item.m.fecha} />
  ))

function FilaTabla({ item, mismoDia }: { item: Item; mismoDia: boolean }) {
  const { m, titulo, detalle, estado } = item
  const ruta = `/movimientos/${m.id}`
  const { replace, ...fila } = useFila(ruta)
  const { abierto } = usePanel()
  return (
    <tr
      className={styles.fila}
      data-abierta={abierto === ruta || undefined}
      data-anulada={estado === 'Anulado' || undefined}
    >
      <td data-columna="fecha" className={mismoDia ? styles.repetida : undefined}>
        <span className={mismoDia ? 'visually-hidden' : undefined}>{ddmm(m.fecha)}</span>
      </td>
      <td data-columna="concepto">
        <Link to={ruta} state={desdeAca} replace={replace} className={styles.abrir} {...fila}>
          {titulo}
        </Link>
        {detalle && <span className={styles.detalle}> {detalle}</span>}
      </td>
      <td data-columna="unidad">{m.unidad}</td>
      <td data-columna="persona" className={libro.suave}>
        {m.persona}
      </td>
      <td data-columna="cuenta" className={libro.suave}>
        {m.cuenta}
      </td>
      <td data-columna="estado">
        {estado === 'Parcial' ? (
          <span className={libro.naranja}>
            Falta, de <Monto centavos={item.total} />
          </span>
        ) : (
          <span className={TONOS[estado] ? libro[TONOS[estado]] : libro.suave}>{estado}</span>
        )}
      </td>
      <td
        data-columna="monto"
        className={`${libro.numero} ${libro.fuerte} ${m.tipo === 'Ingreso' && estado === 'Cobrado' ? libro.verde : ''}`}
      >
        <Monto centavos={item.monto} {...(m.tipo === 'Gasto' && { signo: 'gasto' })} />
      </td>
    </tr>
  )
}

// Buscar en todos los meses ----------------------------------------------------------------------

function Encontrados({ datos, filtros, hoy }: { datos: Datos; filtros: Filtros; hoy: Fecha }) {
  const meses = useMemo(() => buscarEnTodo(datos, hoy, filtros), [datos, hoy, filtros])
  const cuantos = sumar(meses, (m) => m.items.length + m.viejos.length)
  return (
    <>
      <p role="status" className={styles.cuantos}>
        {cuantos === 0
          ? 'Nada coincide en ningún mes.'
          : `${plural(cuantos, 'resultado')} en todos los meses`}
      </p>
      {meses.map(({ mes, items, viejos }) => (
        <Grupo key={mes} titulo={mayuscula(nombreMes(mes))}>
          {items.map((i) => (
            <Fila key={i.id} item={i} conFecha />
          ))}
          {viejos.map((v, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: el historial no cambia.
            <Renglon key={i} titulo={v.detalle} sub={`${v.categoria} · del historial`} apagado />
          ))}
        </Grupo>
      ))}
    </>
  )
}
