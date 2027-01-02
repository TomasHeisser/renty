import { type FormEvent, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import {
  campos,
  FilaFecha,
  FilaOpciones,
  FilaPlata,
  irAlPrimerProblema,
  Pie,
} from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Plegado, RenglonTilde, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { useBorrador } from '../comun/useBorrador.ts'
import { pagar } from '../dominio/cobros.ts'
import { mesDe, problemaDeFecha, sumarMeses } from '../dominio/fechas.ts'
import { porPagar } from '../dominio/inicio.ts'
import { partirConcepto } from '../dominio/lista.ts'
import { leerPlata, plataEnCampo } from '../dominio/plata.ts'
import { plural } from '../dominio/textos.ts'
import { type CuentaReal, falta, type Movimiento, sumar } from '../dominio/tipos.ts'
import { cuandoVence } from '../inicio/Inicio.tsx'
import { Pagina } from '../navegacion/Pagina.tsx'
import { CUENTAS } from './Cargar.tsx'
import { Lugar, useAvisoDeFecha } from './Lugar.tsx'
import { Tareas } from './Tareas.tsx'

export function Pagar() {
  const datos = useDatos()
  const hoy = useHoy()
  const { guardar } = useGuardar()
  const [params] = useSearchParams()
  const mes = mesDe(hoy)
  const todos = porPagar(datos, sumarMeses(mes, 240))
  const {
    valores: { tildados, montos, cuenta, fecha },
    poner,
  } = useBorrador(
    'pagar',
    {
      tildados: params.get('ids')?.split(',').filter(Boolean) ?? [],
      montos: {} as Record<string, string>,
      cuenta: 'Banco' as CuentaReal,
      fecha: '',
    },
    'lo que ibas a pagar',
    (v) => todos.some((m) => v.tildados.includes(m.id)),
  )
  const [enCerrado, setEnCerrado] = useState(false)
  const [reviso, setReviso] = useState(false)

  const laFecha = fecha || hoy
  const avisoFecha = useAvisoDeFecha(laFecha)
  const elegidos = todos.filter((m) => tildados.includes(m.id))
  const vencidas = todos.filter((m) => m.fecha < hoy)
  const deEsteMes = todos.filter((m) => m.fecha >= hoy && mesDe(m.fecha) <= mes)
  const despues = todos.filter((m) => m.fecha >= hoy && mesDe(m.fecha) > mes)

  const escrito = (m: Movimiento) => montos[m.id] ?? plataEnCampo(m.monto)
  /** Lo que viene con centavos y no se tocó, queda exacto. */
  const montoDe = (m: Movimiento) => (montos[m.id] === undefined ? m.monto : leerPlata(escrito(m)))
  const total = sumar(elegidos, (m) => montoDe(m) ?? 0)
  const mal = Boolean(problemaDeFecha(laFecha)) || elegidos.some((m) => !montoDe(m))

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (mal || elegidos.length === 0) {
      setReviso(true)
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    const plan = guardar((d) =>
      pagar(d, {
        items: elegidos.map((m) => {
          const monto = montoDe(m)
          return { id: m.id, ...(monto !== null && monto !== m.monto && { monto }) }
        }),
        cuenta,
        fecha: laFecha,
        permitirCerrado: enCerrado,
      }),
    )
    if (!plan) return
    // Se queda acá, para seguir pagando.
    poner({ tildados: [], montos: {} })
    setReviso(false)
  }

  const renglon = (m: Movimiento) => (
    <RenglonTilde
      key={m.id}
      tildado={tildados.includes(m.id)}
      alCambiar={(si) =>
        poner({ tildados: si ? [...tildados, m.id] : tildados.filter((x) => x !== m.id) })
      }
      titulo={partirConcepto(m.concepto).titulo}
      sub={cuandoVence(m, hoy)}
      tonoSub={m.fecha < hoy ? 'rojo' : undefined}
      cuanto={<Monto centavos={m.monto} />}
    />
  )
  const todasTildadas = vencidas.every((m) => tildados.includes(m.id))

  return (
    <Pagina titulo="Pagar" volver="/" esTarea>
      <form className={campos.form} onSubmit={enviar} noValidate>
        <Tareas actual="pagar" />
        {todos.length === 0 && <Vacio>No falta pagar nada.</Vacio>}
        {vencidas.length > 0 && (
          <Grupo
            titulo="Vencidas"
            total={
              <button
                type="button"
                className={botones.link}
                onClick={() => {
                  const otras = tildados.filter((id) => !vencidas.some((m) => m.id === id))
                  poner({
                    tildados: todasTildadas ? otras : [...otras, ...vencidas.map((m) => m.id)],
                  })
                }}
              >
                {todasTildadas ? 'Destildar' : 'Tildar todas'}
              </button>
            }
          >
            {vencidas.map(renglon)}
          </Grupo>
        )}
        {deEsteMes.length > 0 && (
          <Grupo titulo="Este mes" total={<Monto centavos={sumar(deEsteMes, falta)} />}>
            {deEsteMes.map(renglon)}
          </Grupo>
        )}
        {despues.length > 0 && (
          <Grupo titulo="Más adelante" total={<Monto centavos={sumar(despues, falta)} />}>
            {despues.map(renglon)}
          </Grupo>
        )}
        {elegidos.length > 0 && (
          <Grupo>
            <FilaOpciones
              nombre="Pagado con"
              opciones={CUENTAS}
              valor={cuenta}
              alCambiar={(nueva) => poner({ cuenta: nueva })}
            />
            <FilaFecha
              nombre="Fecha"
              valor={laFecha}
              alCambiar={(nueva) => poner({ fecha: nueva })}
              problema={reviso ? problemaDeFecha(laFecha) : ''}
              ayuda={avisoFecha}
            />
            <Plegado
              titulo="Pagué otro monto"
              abierto={reviso && elegidos.some((m) => !montoDe(m))}
            >
              {elegidos.map((m) => (
                <FilaPlata
                  key={m.id}
                  nombre={partirConcepto(m.concepto).titulo}
                  valor={escrito(m)}
                  alCambiar={(texto) => poner({ montos: { ...montos, [m.id]: texto } })}
                  exacto={montos[m.id] === undefined}
                  problema={reviso && !montoDe(m) ? 'Falta el monto.' : ''}
                />
              ))}
            </Plegado>
          </Grupo>
        )}
        {elegidos.length > 0 && (
          <Lugar fecha={laFecha} enCerrado={enCerrado} alCambiar={setEnCerrado} />
        )}
        {todos.length > 0 && (
          <Pie
            texto="Marcar como pagado"
            deshabilitado={elegidos.length === 0}
            resumen={
              elegidos.length > 0 && (
                <>
                  <span className={libro.sub}>
                    {plural(elegidos.length, 'elegida', 'elegidas')}
                  </span>
                  <strong>
                    <Monto centavos={total} />
                  </strong>
                </>
              )
            }
          />
        )}
      </form>
    </Pagina>
  )
}
