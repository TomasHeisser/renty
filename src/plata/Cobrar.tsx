import { type FormEvent, useId, useRef, useState } from 'react'
import { useLocation, useParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import { campos, FilaFecha, FilaPlata, Opciones, Pie, Problema } from '../comun/campos.tsx'
import { copiar } from '../comun/compartir.ts'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Renglon, RenglonTilde, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { useBorrador } from '../comun/useBorrador.ts'
import {
  aDescontar,
  cobrar,
  type PedidoCobro,
  type PlanCobro,
  pendientesDe,
  textoDeuda,
} from '../dominio/cobros.ts'
import { recibo, telefonoDe } from '../dominio/estadoCuenta.ts'
import {
  ddmm,
  type Fecha,
  mayuscula,
  mesDe,
  problemaDeFecha,
  sumarMeses,
} from '../dominio/fechas.ts'
import { deudores, textoMeses, vencido } from '../dominio/inicio.ts'
import { partirConcepto } from '../dominio/lista.ts'
import { leerPlata, plataEnCampo, plataEntera, TOLERANCIA } from '../dominio/plata.ts'
import { enlaceDeWhatsApp } from '../dominio/telefono.ts'
import { plural } from '../dominio/textos.ts'
import { Aviso, type Datos, falta, type Movimiento, sumar } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useVolver } from '../navegacion/Volver.tsx'
import { Lugar, useAvisoDeFecha } from './Lugar.tsx'
import { Tareas } from './Tareas.tsx'

/** Quién te pagó. */
export function Cobrar() {
  const datos = useDatos()
  const hoy = useHoy()
  const { state } = useLocation()
  const mes = mesDe(hoy)
  const ahora = deudores(datos, mes, hoy)
  const todos = deudores(datos, sumarMeses(mes, 240), hoy)
  const despues = todos.filter((d) => !ahora.some((a) => a.persona === d.persona))
  const mostrar = (d: (typeof todos)[number], total: number) => {
    const resto = (todos.find((t) => t.persona === d.persona)?.total ?? total) - total
    return (
      <Renglon
        key={d.persona}
        titulo={d.persona || 'Sin nombre'}
        sub={[
          `${d.unidades.join(', ')} · ${textoMeses(d.movimientos)}`,
          resto > 0 ? `y ${plataEntera(resto)} de después` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
        cuanto={<Monto centavos={total} />}
        tono={d.vencido ? 'rojo' : undefined}
        a={`/cobrar/${encodeURIComponent(d.persona)}`}
        estadoDeRuta={state}
      />
    )
  }
  return (
    <Pagina titulo="Cobrar" volver="/" esTarea>
      <div className={libro.pagina}>
        <Tareas actual="cobrar" />
        {todos.length === 0 && <Vacio>Nadie debe nada.</Vacio>}
        {ahora.length > 0 && (
          <Grupo titulo="Deben ahora">{ahora.map((d) => mostrar(d, d.total))}</Grupo>
        )}
        {despues.length > 0 && (
          <Grupo titulo="Más adelante">{despues.map((d) => mostrar(d, d.total))}</Grupo>
        )}
      </div>
    </Pagina>
  )
}

export function CobrarA() {
  const { persona = '' } = useParams()
  const datos = useDatos()
  const [hecho, setHecho] = useState<Hecho>()

  if (hecho) return <Cobrado persona={persona} {...hecho} />
  if (pendientesDe(datos, persona).length === 0) {
    return (
      <Pagina titulo={persona} volver="/cobrar" esTarea>
        <Vacio>{persona} no debe nada.</Vacio>
      </Pagina>
    )
  }
  return <Formulario key={persona} persona={persona} datos={datos} alCobrar={setHecho} />
}

type Hecho = {
  plan: PlanCobro
  fecha: Fecha
  cobrados: Movimiento[]
  descontados: Movimiento[]
}
type Modo = 'elegir' | 'monto'

function Formulario({
  persona,
  datos,
  alCobrar,
}: {
  persona: string
  datos: Datos
  alCobrar: (hecho: Hecho) => void
}) {
  const hoy = useHoy()
  const { guardar } = useGuardar()
  const pendientes = pendientesDe(datos, persona)
  const descuentos = aDescontar(datos, persona)
  const ahora = pendientes.filter((m) => m.periodo <= mesDe(hoy))
  const despues = pendientes.filter((m) => m.periodo > mesDe(hoy))

  const [alAbrir] = useState(() => ahora.map((m) => m.id))
  const inicial = {
    modo: 'elegir' as Modo,
    // Sin tocar: lo que se debe hasta este mes, y la plata que se completa sola.
    elegidos: null as string[] | null,
    aDescuento: [] as string[],
    banco: null as string | null,
    efectivo: null as string | null,
    fecha: '',
    sobranteAAjuste: false,
  }
  const { valores, poner, terminar } = useBorrador(
    `cobrar:${persona}`,
    inicial,
    `el cobro a ${persona}`,
    (v) => Boolean(v.elegidos || v.aDescuento.length || v.banco || v.efectivo || v.fecha),
  )
  const { modo, aDescuento, banco, efectivo, fecha, sobranteAAjuste } = valores
  const elegidos = valores.elegidos ?? alAbrir
  const [enCerrado, setEnCerrado] = useState(false)
  const [reviso, setReviso] = useState(false)
  const idProblema = useId()

  const laFecha = fecha || hoy
  const avisoFecha = useAvisoDeFecha(laFecha)
  // Lo que ya no está pendiente, porque se cobró en otro lado, deja de contar.
  const ids = elegidos.filter((id) => pendientes.some((m) => m.id === id))
  const descuenta = aDescuento.filter((id) => descuentos.some((m) => m.id === id))
  const total = sumar(
    pendientes.filter((m) => ids.includes(m.id)),
    falta,
  )
  const descontado = sumar(
    descuentos.filter((m) => descuenta.includes(m.id)),
    falta,
  )
  const aEntrar = Math.max(0, total - descontado)

  // En "Elegir", la cuenta que no se escribió se completa sola con lo que falta. Si se escribieron
  // las dos, no se toca ninguna.
  const escrito = { banco: leerPlata(banco ?? ''), efectivo: leerPlata(efectivo ?? '') }
  const resto = (otro: number | null) => Math.max(0, aEntrar - (otro ?? 0))
  const completa = modo === 'elegir'
  const elBanco =
    banco !== null || !completa ? escrito.banco : resto(efectivo === null ? 0 : escrito.efectivo)
  const elEfectivo =
    efectivo !== null || !completa ? escrito.efectivo : banco === null ? 0 : resto(escrito.banco)
  const textoCuenta = (texto: string | null, valor: number | null) =>
    texto ?? (valor ? plataEnCampo(valor) : '')

  const pedido: PedidoCobro = {
    persona,
    ids: modo === 'elegir' ? ids : null,
    banco: elBanco ?? 0,
    efectivo: elEfectivo ?? 0,
    fecha: laFecha,
    descuentos: descuenta,
    sobranteAAjuste,
    permitirCerrado: enCerrado,
  }
  let plan: PlanCobro | null = null
  let problema = ''
  try {
    plan = cobrar(datos, pedido, hoy)
  } catch (error) {
    if (!(error instanceof Aviso)) throw error
    problema = error.message
  }
  const entra = (elBanco ?? 0) + (elEfectivo ?? 0)
  const sobra = entra + descontado - (modo === 'elegir' ? total : sumar(pendientes, falta))
  const pideSobrante = entra > 0 && sobra >= TOLERANCIA

  const con = (lista: string[], id: string, si: boolean) =>
    si ? [...lista, id] : lista.filter((x) => x !== id)
  function elegir(id: string, si: boolean) {
    const nuevos = con(elegidos, id, si)
    const comoAlAbrir =
      nuevos.length === alAbrir.length && alAbrir.every((otro) => nuevos.includes(otro))
    poner({ elegidos: comoAlAbrir ? null : nuevos })
  }

  const enviado = useRef<object>(undefined)
  function enviar(evento: FormEvent) {
    evento.preventDefault()
    setReviso(true)
    if (!plan) return
    const tocados = new Set(plan.cambios.map((c) => c.id))
    const cobrados = pendientes.filter((m) => tocados.has(m.id))
    const descontados = descuentos.filter((m) => tocados.has(m.id))
    // Dos toques en el mismo instante son uno solo.
    if (enviado.current === pedido) return
    const listo = guardar((d) => cobrar(d, pedido, hoy))
    if (!listo) return
    enviado.current = pedido
    terminar()
    alCobrar({ plan: listo, fecha: laFecha, cobrados, descontados })
  }

  const renglon = (m: Movimiento) => {
    const { titulo, detalle } = partirConcepto(m.concepto)
    const vencio = vencido(m, hoy)
    const sub = mayuscula(
      [detalle, vencio ? `venció el ${ddmm(m.fecha)}` : ''].filter(Boolean).join(' · '),
    )
    return modo === 'elegir' ? (
      <RenglonTilde
        key={m.id}
        tildado={ids.includes(m.id)}
        alCambiar={(si) => elegir(m.id, si)}
        titulo={titulo}
        sub={sub}
        tonoSub={vencio ? 'rojo' : undefined}
        cuanto={<Monto centavos={m.monto} />}
      />
    ) : (
      <Renglon
        key={m.id}
        titulo={titulo}
        sub={sub}
        tonoSub={vencio ? 'rojo' : undefined}
        cuanto={<Monto centavos={m.monto} />}
      />
    )
  }

  return (
    <Pagina titulo={persona} sub="Cobrar" volver="/cobrar" esTarea>
      <form className={campos.form} onSubmit={enviar} noValidate>
        <Opciones<Modo>
          nombre="Cómo cobrar"
          opciones={[
            ['elegir', 'Elegir qué pagó'],
            ['monto', 'Poner un monto'],
          ]}
          valor={modo}
          alCambiar={(nuevo) => poner({ modo: nuevo, banco: null, efectivo: null })}
        />
        {ahora.length > 0 && (
          <Grupo
            titulo={modo === 'elegir' ? 'Qué te pagó' : 'Se reparte en'}
            total={<Monto centavos={sumar(ahora, falta)} />}
          >
            {ahora.map(renglon)}
          </Grupo>
        )}
        {despues.length > 0 && (
          <Grupo titulo="Más adelante" total={<Monto centavos={sumar(despues, falta)} />}>
            {despues.map(renglon)}
          </Grupo>
        )}
        {descuentos.length > 0 && (
          <Grupo titulo="A descontar">
            {descuentos.map((m) => (
              <RenglonTilde
                key={m.id}
                tildado={descuenta.includes(m.id)}
                alCambiar={(si) => poner({ aDescuento: con(aDescuento, m.id, si) })}
                titulo={partirConcepto(m.concepto).titulo}
                sub="Se lo debés: se paga en este cobro"
                cuanto={<Monto centavos={m.monto} signo="gasto" />}
              />
            ))}
          </Grupo>
        )}
        <Grupo titulo="Cuánto entró">
          <FilaPlata
            nombre="Banco"
            valor={textoCuenta(banco, elBanco)}
            alCambiar={(texto) => poner({ banco: texto })}
            onFocus={(evento) => evento.target.select()}
          />
          <FilaPlata
            nombre="Efectivo"
            valor={textoCuenta(efectivo, elEfectivo)}
            alCambiar={(texto) => poner({ efectivo: texto })}
            onFocus={(evento) => evento.target.select()}
          />
          <FilaFecha
            nombre="Fecha"
            valor={laFecha}
            alCambiar={(nueva) => poner({ fecha: nueva })}
            problema={reviso ? problemaDeFecha(laFecha) : ''}
            ayuda={avisoFecha}
          />
        </Grupo>
        {pideSobrante && (
          <Grupo>
            <RenglonTilde
              tildado={sobranteAAjuste}
              alCambiar={(si) => poner({ sobranteAAjuste: si })}
              titulo={`Mandar ${plataEntera(sobra)} a ajuste`}
              sub="Entró más de lo que se cobra"
              tonoSub={reviso && !sobranteAAjuste ? 'rojo' : undefined}
            />
          </Grupo>
        )}
        <Lugar fecha={laFecha} enCerrado={enCerrado} alCambiar={setEnCerrado} />
        {reviso && problema && <Problema id={idProblema}>{problema}</Problema>}
        <Pie
          texto={
            entra > 0
              ? `Cobrar ${plataEntera(entra)}`
              : plan
                ? `Compensar ${plataEntera(plan.descontado)}`
                : 'Cobrar'
          }
          falta={
            plan
              ? [
                  textoDeuda(plan.deuda) ? `${persona} ${textoDeuda(plan.deuda)}` : 'Queda al día',
                  plan.leDebe ? `le seguís debiendo ${plataEntera(plan.leDebe)}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : entra > 0 || descontado > 0 || ids.length === 0
                ? problema
                : ''
          }
        />
      </form>
    </Pagina>
  )
}

/** Lo que se cobró, con el recibo por si se quiere mandar. */
function Cobrado({ persona, plan, fecha, cobrados, descontados }: Hecho & { persona: string }) {
  const datos = useDatos()
  const volver = useVolver('/')
  const [texto, setTexto] = useState(() =>
    recibo(cobrados, plan.entro, fecha, plan.deuda.ahora, {
      monto: plan.descontado,
      conceptos: descontados.map((m) => m.concepto),
    }),
  )
  const id = useId()
  const telefono = telefonoDe(datos, persona)
  return (
    <Pagina
      titulo={
        plan.entro
          ? `Cobraste ${plataEntera(plan.entro)}`
          : `Compensaste ${plataEntera(plan.descontado)}`
      }
      sub={persona}
      volver="/"
      esTarea
    >
      <div className={campos.form}>
        <Grupo
          titulo="Recibo"
          nota={plan.deuda.ahora > 0 ? `${persona} ${textoDeuda(plan.deuda)}.` : undefined}
        >
          <div className={campos.fila}>
            <label className="visually-hidden" htmlFor={id}>
              Texto del recibo
            </label>
            <textarea
              id={id}
              className={campos.largo}
              rows={Math.min(10, texto.split('\n').length + 1)}
              value={texto}
              onChange={(evento) => setTexto(evento.target.value)}
            />
          </div>
        </Grupo>
        <div className={libro.botones}>
          {telefono && (
            <a
              className={`${botones.secondary} pressable`}
              href={enlaceDeWhatsApp(telefono, texto)}
              target="_blank"
              rel="noreferrer"
            >
              Mandar por WhatsApp
            </a>
          )}
          <button
            type="button"
            className={botones.secondary}
            onClick={() => copiar(texto, 'Recibo copiado')}
          >
            Copiar
          </button>
        </div>
        <div className={campos.pie}>
          <button type="button" className={campos.guardar} onClick={volver}>
            Listo
          </button>
        </div>
      </div>
      <p className="visually-hidden">{plural(cobrados.length, 'concepto')}</p>
    </Pagina>
  )
}
