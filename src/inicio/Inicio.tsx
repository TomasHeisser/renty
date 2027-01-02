import { IconEye, IconEyeOff } from '@tabler/icons-react'
import { Link, useNavigate } from 'react-router'
import { useDatos, useFoto } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import { useHoy, useMes } from '../comun/dia.ts'
import { IconoCategoria } from '../comun/Icono.tsx'
import { Grupo, libro, Plegado, Renglon, RenglonAviso } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { alternarMontos, useMontosOcultos } from '../comun/ocultar.ts'
import { avisosDeHoy, avisosDelServicio } from '../dominio/avisos.ts'
import { textoDiferencia, ultimoControl } from '../dominio/cierre.ts'
import { esCero } from '../dominio/cuentas.ts'
import { ddmm, type Mes, mesDe, nombreCorto, venceEl } from '../dominio/fechas.ts'
import {
  type Deudor,
  deudores,
  elMes,
  enQueSeFue,
  type FilaUnidad,
  facturasPagas,
  porPagar,
  porUnidad,
  saldoDe,
  textoMeses,
  vencido,
} from '../dominio/inicio.ts'
import { partirConcepto } from '../dominio/lista.ts'
import { plural } from '../dominio/textos.ts'
import { type Datos, falta, type Movimiento, sumar } from '../dominio/tipos.ts'
import paginaStyles from '../navegacion/Pagina.module.css'
import { Pagina } from '../navegacion/Pagina.tsx'
import { MesElegido } from '../navegacion/SelectorMes.tsx'
import { useAncho } from '../navegacion/useAncho.ts'
import { desdeAca } from '../navegacion/Volver.tsx'
import { useAbrirSaldos } from '../plata/abrirSaldos.ts'
import styles from './Inicio.module.css'

export function Inicio() {
  const datos = useDatos()
  const hoy = useHoy()
  const mes = useMes()
  const ancho = useAncho()
  const esteMes = mes === mesDe(hoy)
  const { servicio } = useFoto()
  const avisos = esteMes ? [...avisosDelServicio(servicio), ...avisosDeHoy(datos, hoy)] : []

  return (
    <Pagina
      titulo="Inicio"
      cabeza={<MesElegido />}
      acciones={
        <>
          {ancho && <Acciones />}
          <OcultarMontos />
        </>
      }
    >
      <div className={libro.pagina}>
        {avisos.length > 0 && (
          <div className={styles.avisos}>
            {avisos.map(({ id, texto, ir, urgente }) => (
              <RenglonAviso key={id} texto={texto} a={ir} urgente={urgente} />
            ))}
          </div>
        )}
        {ancho ? (
          <div className={libro.columnas} data-lado>
            <div className={libro.columna}>
              <PorCobrar datos={datos} mes={mes} hoy={hoy} enTabla />
              <PorPagar datos={datos} mes={mes} hoy={hoy} />
            </div>
            <div className={libro.columna}>
              <Saldo datos={datos} mes={mes} hoy={hoy} />
              <ElMes datos={datos} mes={mes} />
              <EnQueSeFue datos={datos} mes={mes} />
            </div>
          </div>
        ) : (
          <>
            <Saldo datos={datos} mes={mes} hoy={hoy} />
            <Acciones />
            <PorCobrar datos={datos} mes={mes} hoy={hoy} />
            <PorPagar datos={datos} mes={mes} hoy={hoy} />
            <ElMes datos={datos} mes={mes} enFila />
            <EnQueSeFue datos={datos} mes={mes} />
          </>
        )}
      </div>
    </Pagina>
  )
}

function OcultarMontos() {
  const ocultos = useMontosOcultos()
  const Icono = ocultos ? IconEyeOff : IconEye
  return (
    <button
      type="button"
      className={`${paginaStyles.accion} pressable`}
      aria-label="Ocultar los totales"
      aria-pressed={ocultos}
      onClick={alternarMontos}
    >
      <Icono aria-hidden="true" size={20} />
    </button>
  )
}

const Acciones = () => (
  <div className={libro.botones}>
    <Link to="/cobrar" state={desdeAca} className={`${botones.primary} pressable`}>
      Cobrar
    </Link>
    <Link to="/pagar" state={desdeAca} className={`${botones.secondary} ${styles.pagar} pressable`}>
      Pagar
    </Link>
  </div>
)

type Parte = { datos: Datos; mes: Mes; hoy: string }

function Saldo({ datos, mes, hoy }: Parte) {
  const abrir = useAbrirSaldos()
  const saldo = saldoDe(datos, mes, hoy)
  const control = ultimoControl(datos)
  const esActual = mes === mesDe(hoy)
  const texto =
    saldo.origen === 'real'
      ? `Lo que había al cerrar ${nombreCorto(mes)}`
      : control
        ? `Control del ${ddmm(control.fecha)}: ${textoDiferencia(control.total)}`
        : 'Todavía sin controlar'
  return (
    <section className={styles.saldo}>
      <h2>Saldo</h2>
      <strong>
        <Monto centavos={saldo.banco + saldo.efectivo} privado />
      </strong>
      <dl className={styles.cuentas}>
        <div>
          <dt>Banco</dt>
          <dd>
            <Monto centavos={saldo.banco} privado />
          </dd>
        </div>
        <div>
          <dt>Efectivo</dt>
          <dd>
            <Monto centavos={saldo.efectivo} privado />
          </dd>
        </div>
      </dl>
      {(esActual || saldo.origen === 'real') && (
        <div className={styles.pieSaldo}>
          <span
            className={`${libro.sub} ${control && !esCero(control.total) && control.total < 0 && saldo.origen !== 'real' ? libro.rojo : ''}`}
          >
            {texto}
          </span>
          {esActual && (
            <button type="button" className={botones.link} onClick={abrir}>
              Controlar saldos
            </button>
          )}
        </div>
      )}
    </section>
  )
}

const rutaCuenta = (persona: string) => `/cuentas/${encodeURIComponent(persona)}`

function PorCobrar({ datos, mes, hoy, enTabla }: Parte & { enTabla?: boolean }) {
  const gente = deudores(datos, mes, hoy)
  const unidades = porUnidad(datos, mes, hoy)
  const total = sumar(gente, (d) => d.total)
  const lista = new Intl.ListFormat('es')
  const alDia = unidades.filter((u) => u.estado === 'Al día').map((u) => u.unidad)
  const vacios = unidades.filter((u) => u.estado === 'Vacío').map((u) => u.unidad)
  const grupo = {
    titulo: 'Por cobrar',
    total: <Monto centavos={total} privado />,
    tono: gente.some((d) => d.vencido) ? ('rojo' as const) : undefined,
  }
  if (enTabla) {
    return (
      <Grupo {...grupo}>
        <TablaUnidades unidades={unidades} gente={gente} />
      </Grupo>
    )
  }
  const nota = [
    alDia.length ? `Al día: ${lista.format(alDia)}.` : '',
    vacios.length ? `${vacios.length > 1 ? 'Vacíos' : 'Vacío'}: ${lista.format(vacios)}.` : '',
  ].join(' ')
  return (
    <Grupo {...grupo} nota={nota}>
      {gente.length === 0 ? (
        <Renglon titulo="Nadie debe nada" apagado />
      ) : (
        gente.map((d) => (
          <Renglon
            key={d.persona}
            titulo={d.persona || 'Sin nombre'}
            sub={queDebe(d)}
            cuanto={<Monto centavos={d.total} />}
            tono={d.vencido ? 'rojo' : undefined}
            a={d.persona ? rutaCuenta(d.persona) : `/movimientos/${d.movimientos[0]?.id}`}
          />
        ))
      )}
    </Grupo>
  )
}

const queDebe = (d: Deudor) =>
  [d.unidades.join(', '), textoMeses(d.movimientos), plural(d.movimientos.length, 'concepto')].join(
    ' · ',
  )

function TablaUnidades({ unidades, gente }: { unidades: FilaUnidad[]; gente: Deudor[] }) {
  const navegar = useNavigate()
  const conDeuda = (u: FilaUnidad) => gente.find((d) => d.unidades.includes(u.unidad))
  // Lo que debe alguien por algo que no es de una unidad que se alquila.
  const sueltos = gente.filter((d) => !d.unidades.some((n) => unidades.some((u) => u.unidad === n)))
  const orden = { Debe: 0, 'A cobrar': 1, 'Al día': 2, Vacío: 3 }
  const filas = [...unidades].sort((a, b) => orden[a.estado] - orden[b.estado])
  return (
    <table className={`${libro.tabla} ${styles.unidades}`}>
      <thead>
        <tr>
          <th scope="col">Unidad</th>
          <th scope="col">Inquilino</th>
          <th scope="col" className={styles.opcional}>
            Qué debe
          </th>
          <th scope="col" className={`${libro.numero} ${styles.opcional}`}>
            Alquiler
          </th>
          <th scope="col" className={libro.numero}>
            Debe
          </th>
        </tr>
      </thead>
      <tbody>
        {filas.map((u) => {
          const d = conDeuda(u)
          const ir = d?.persona ? rutaCuenta(d.persona) : undefined
          return (
            <tr
              key={u.unidad}
              className={ir && styles.seToca}
              onClick={() => ir && navegar(ir, { state: desdeAca })}
            >
              <th scope="row">
                {ir ? (
                  <Link to={ir} state={desdeAca} onClick={(evento) => evento.stopPropagation()}>
                    {u.unidad}
                  </Link>
                ) : (
                  <span className={u.estado === 'Vacío' ? libro.suave : undefined}>{u.unidad}</span>
                )}
              </th>
              <td className={u.inquilino ? undefined : libro.suave}>{u.inquilino || 'Vacío'}</td>
              <td className={`${libro.suave} ${styles.opcional}`}>
                {d
                  ? `${textoMeses(d.movimientos)} · ${plural(d.movimientos.length, 'concepto')}`
                  : u.estado === 'Al día'
                    ? 'Al día'
                    : ''}
              </td>
              <td className={`${libro.numero} ${libro.suave} ${styles.opcional}`}>
                {u.alquiler > 0 && <Monto centavos={u.alquiler} />}
              </td>
              <td className={`${libro.numero} ${libro.fuerte}`}>
                {u.debe > 0 && (
                  <span className={u.estado === 'Debe' ? libro.rojo : undefined}>
                    <Monto centavos={u.debe} />
                  </span>
                )}
              </td>
            </tr>
          )
        })}
        {sueltos.map((d) => (
          <tr
            key={d.persona}
            className={styles.seToca}
            onClick={() =>
              navegar(d.persona ? rutaCuenta(d.persona) : `/movimientos/${d.movimientos[0]?.id}`, {
                state: desdeAca,
              })
            }
          >
            <th scope="row">{d.unidades.join(', ')}</th>
            <td>{d.persona || 'Sin nombre'}</td>
            <td className={`${libro.suave} ${styles.opcional}`}>{textoMeses(d.movimientos)}</td>
            <td className={styles.opcional} />
            <td className={`${libro.numero} ${libro.fuerte} ${d.vencido ? libro.rojo : ''}`}>
              <Monto centavos={d.total} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** `Venció el 14/12 · Bim. 06, cuota 1` */
export function cuandoVence(m: Movimiento, hoy: string) {
  const { detalle } = partirConcepto(m.concepto)
  const cuando = venceEl(m.fecha, hoy)
  return [cuando, detalle].filter(Boolean).join(' · ')
}

function PorPagar({ datos, mes, hoy }: Parte) {
  const pendientes = porPagar(datos, mes)
  const pagas = facturasPagas(datos, mes)
  const total = sumar(pendientes, falta)
  return (
    <Grupo titulo="Por pagar" total={<Monto centavos={total} privado />}>
      {pendientes.length === 0 && <Renglon titulo="Todo pagado" apagado />}
      {pendientes.map((m) => (
        <Renglon
          key={m.id}
          icono={<IconoCategoria de={m.categoria} />}
          titulo={partirConcepto(m.concepto).titulo}
          sub={cuandoVence(m, hoy)}
          tonoSub={vencido(m, hoy) ? 'rojo' : undefined}
          cuanto={<Monto centavos={m.monto} />}
          a={{ pathname: '/pagar', search: `?ids=${m.id}` }}
        />
      ))}
      {pagas.length > 0 && (
        <Plegado
          titulo={plural(pagas.length, 'boleta pagada', 'boletas pagadas')}
          cuanto={<Monto centavos={sumar(pagas, (m) => m.monto)} />}
        >
          {pagas.map((m) => (
            <Renglon
              key={m.id}
              titulo={partirConcepto(m.concepto).titulo}
              sub={`Pagada el ${ddmm(m.diaReal ?? m.fecha)}`}
              cuanto={<Monto centavos={m.monto} />}
              apagado
              a={`/movimientos/${m.id}`}
            />
          ))}
        </Plegado>
      )}
    </Grupo>
  )
}

function ElMes({ datos, mes, enFila }: Omit<Parte, 'hoy'> & { enFila?: boolean }) {
  const { entro, salio, neto } = elMes(datos, mes)
  if (enFila) {
    return (
      <Grupo titulo="El mes">
        <dl className={styles.elMes}>
          <div>
            <dt>Entró</dt>
            <dd className={entro ? libro.verde : undefined}>
              <Monto centavos={entro} privado />
            </dd>
          </div>
          <div>
            <dt>Salió</dt>
            <dd>
              {salio ? <Monto centavos={salio} signo="gasto" privado /> : <Monto centavos={0} />}
            </dd>
          </div>
          <div>
            <dt>Neto</dt>
            <dd>
              <Monto centavos={neto} signo="siempre" privado />
            </dd>
          </div>
        </dl>
      </Grupo>
    )
  }
  return (
    <Grupo titulo="El mes">
      <Renglon
        titulo="Entró"
        cuanto={<Monto centavos={entro} privado />}
        tono={entro ? 'verde' : undefined}
      />
      <Renglon
        titulo="Salió"
        cuanto={salio ? <Monto centavos={salio} signo="gasto" privado /> : <Monto centavos={0} />}
      />
      <Renglon
        forma="suma"
        titulo="Neto"
        cuanto={<Monto centavos={neto} signo="siempre" privado />}
      />
    </Grupo>
  )
}

function EnQueSeFue({ datos, mes }: Omit<Parte, 'hoy'>) {
  const categorias = enQueSeFue(datos, mes)
  if (categorias.length === 0) return null
  return (
    <Grupo titulo="En qué se fue">
      <Categorias
        lista={categorias}
        a={(nombre) => `/movimientos?categoria=${encodeURIComponent(nombre)}`}
      />
    </Grupo>
  )
}

/** Cada categoría con su monto, y una línea con cuánto pesa frente a la más grande. */
export function Categorias({
  lista,
  a,
}: {
  lista: { nombre: string; monto: number }[]
  a?: (nombre: string) => string
}) {
  const mayor = Math.max(...lista.map((c) => c.monto), 1)
  return lista.map(({ nombre, monto }) => {
    const adentro = (
      <>
        <span>
          <b>{nombre}</b>
          <Monto centavos={monto} />
        </span>
        <span className={libro.barra} style={{ width: `${(monto / mayor) * 100}%` }} />
      </>
    )
    const clase = `${libro.renglon} ${libro.categoria}`
    return a ? (
      <Link key={nombre} to={a(nombre)} state={desdeAca} className={`${clase} pressable-row`}>
        {adentro}
      </Link>
    ) : (
      <div key={nombre} className={clase}>
        {adentro}
      </div>
    )
  })
}
