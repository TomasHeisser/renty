import { type FormEvent, useState } from 'react'
import { useParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import {
  campos,
  FilaElegir,
  FilaFecha,
  FilaLarga,
  FilaOpciones,
  FilaTexto,
  irAlPrimerProblema,
  MontoPrincipal,
  Opciones,
  Pie,
} from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, Renglon, RenglonTilde, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { useBorrador } from '../comun/useBorrador.ts'
import { type Correccion, corregir, faltaCobrar, textoMovida } from '../dominio/cobros.ts'
import { avisoDeInicio } from '../dominio/cuentas.ts'
import {
  ddmm,
  type Mes,
  mayuscula,
  mesDe,
  nombreMes,
  problemaDeFecha,
  sumarMeses,
} from '../dominio/fechas.ts'
import { partirConcepto, raizDe } from '../dominio/lista.ts'
import { leerPlata, plataEnCampo, plataEntera } from '../dominio/plata.ts'
import { categoriasDe } from '../dominio/sugerencias.ts'
import {
  Aviso,
  type Cuenta,
  type Datos,
  type Estado,
  hecho,
  type Movimiento,
} from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { useVolver } from '../navegacion/Volver.tsx'

export function EditarMovimiento() {
  const { id = '' } = useParams()
  const datos = useDatos()
  const m = datos.movimientos.find((x) => x.id === id)
  if (!m) {
    return (
      <Pagina titulo="Movimiento" volver="/movimientos">
        <Vacio>Ese movimiento ya no está.</Vacio>
      </Pagina>
    )
  }
  return <Editor key={m.id} datos={datos} m={m} />
}

function Editor({ datos, m }: { datos: Datos; m: Movimiento }) {
  const hoy = useHoy()
  const { guardar } = useGuardar()
  const volver = useVolver('/movimientos')
  const inicial = {
    monto: plataEnCampo(m.monto),
    estado: m.estado,
    concepto: m.concepto,
    fecha: m.fecha,
    cuenta: m.cuenta,
    periodo: m.periodo,
    unidad: m.unidad,
    categoria: m.categoria,
    persona: m.persona,
    notas: m.notas,
  }
  const { titulo } = partirConcepto(m.concepto)
  const { valores: v, cambio, poner, terminar } = useBorrador(`editor:${m.id}`, inicial, titulo)
  const [reviso, setReviso] = useState(false)
  const [enCerrado, setEnCerrado] = useState(false)
  const [dejarSaldo, setDejarSaldo] = useState(true)
  // Si cambió desde otro dispositivo, lo escrito queda, pero hay que volver a confirmarlo.
  const [visto, setVisto] = useState(m.v)
  if (visto !== m.v) {
    setVisto(m.v)
    setEnCerrado(false)
  }

  const seMovio = v.estado === 'Cobrado' || v.estado === 'Pagado'
  // Lo que viene con centavos y no se toca, queda igual. Lo escrito va redondo.
  const monto = v.monto === inicial.monto ? m.monto : leerPlata(v.monto)
  const problemas = {
    monto: monto === null ? 'Falta el monto.' : seMovio && monto === 0 ? 'No puede ser $0.' : '',
    concepto: v.concepto.trim() ? '' : 'Falta qué fue.',
    fecha: problemaDeFecha(v.fecha),
    cuenta: seMovio && !v.cuenta ? 'Elegí una.' : '',
  }
  const mal = Object.values(problemas).some(Boolean)

  const correccion: Correccion = {}
  for (const clave of Object.keys(inicial) as (keyof typeof inicial)[]) {
    if (v[clave] === inicial[clave]) continue
    if (clave === 'monto') {
      if (monto !== null && monto !== m.monto) correccion.monto = monto
    } else Object.assign(correccion, { [clave]: v[clave] })
  }

  const faltan = seMovio && correccion.monto ? faltaCobrar(datos, m, correccion.monto) : 0
  if (faltan && dejarSaldo) correccion.dejarSaldo = true

  // Lo que va a pasar al guardar, para mostrarlo antes.
  let cerrados: Mes[] = []
  let avisoMovida = ''
  let problemaPlan = ''
  if (cambio && !mal) {
    try {
      const plan = corregir(datos, m.id, correccion, true)
      cerrados = plan.cerrados
      if (plan.movida) avisoMovida = textoMovida(plan.movida)
    } catch (error) {
      if (!(error instanceof Aviso)) throw error
      if (Object.keys(correccion).length > 0) problemaPlan = error.message
    }
  }

  /** Al marcarlo hecho, la fecha pasa a hoy: es cuando se movió la plata. */
  function ponerEstado(estado: Estado) {
    const ahora = estado === 'Cobrado' || estado === 'Pagado'
    if (ahora && !hecho(m)) {
      const sinTocar = v.fecha === m.fecha
      poner({ estado, fecha: sinTocar ? hoy : v.fecha, cuenta: v.cuenta || 'Banco' })
    } else if (!ahora && !hecho(m)) poner({ estado, fecha: m.fecha, cuenta: '' })
    else poner({ estado })
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (mal || (cerrados.length > 0 && !enCerrado)) {
      setReviso(true)
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    if (!guardar((d) => corregir(d, m.id, correccion, enCerrado))) return
    terminar()
    volver()
  }

  const partes = datos.movimientos.filter((x) => raizDe(x) === raizDe(m) && x.id !== m.id)
  const boleta =
    m.vinculo?.de === 'boleta' && datos.boletas.some((b) => b.id === m.vinculo?.id)
      ? m.vinculo.id
      : ''
  const contrato = m.vinculo?.de === 'contrato' ? m.vinculo.id : ''
  const hechoComo = m.tipo === 'Ingreso' ? 'Cobrado' : 'Pagado'
  const meses: Mes[] = []
  const ultimo = sumarMeses(mesDe(hoy), 12)
  for (let x = sumarMeses(mesDe(hoy), -24); x <= ultimo; x = sumarMeses(x, 1)) meses.push(x)
  if (!meses.includes(v.periodo)) meses.push(v.periodo)

  return (
    <Pagina titulo={titulo} sub={`${m.unidad} · ${m.tipo}`} volver="/movimientos">
      <form className={campos.form} onSubmit={enviar} noValidate>
        <MontoPrincipal
          valor={v.monto}
          alCambiar={(valor) => poner({ monto: valor })}
          problema={reviso ? problemas.monto : ''}
          // Lo que viene con centavos y no se toca, queda igual.
          exacto={v.monto === inicial.monto}
        />
        {faltan > 0 && (
          <Grupo>
            <RenglonTilde
              tildado={dejarSaldo}
              alCambiar={setDejarSaldo}
              titulo={`Dejar ${plataEntera(faltan)} pendientes`}
              sub={dejarSaldo ? 'Si fue una rebaja, destildalo' : 'No queda debiendo nada'}
            />
          </Grupo>
        )}
        <Opciones
          nombre="Estado"
          opciones={[
            ['Pendiente', 'Pendiente'],
            [hechoComo, hechoComo],
            ['Anulado', 'Anulado'],
          ]}
          valor={v.estado}
          alCambiar={ponerEstado}
        />
        <Grupo>
          <FilaTexto
            nombre="Qué fue"
            valor={v.concepto}
            alCambiar={(concepto) => poner({ concepto })}
            problema={reviso ? problemas.concepto : ''}
          />
          <FilaFecha
            nombre={seMovio ? 'Se movió el' : 'Vence el'}
            valor={v.fecha}
            alCambiar={(fecha) => poner({ fecha })}
            problema={reviso ? problemas.fecha : ''}
            ayuda={
              m.diaReal && v.fecha === m.fecha
                ? `Fue el ${ddmm(m.diaReal)}, después del cierre`
                : seMovio && (!hecho(m) || v.fecha !== m.fecha)
                  ? avisoDeInicio(v.fecha, datos)
                  : ''
            }
          />
          {seMovio && (
            <FilaOpciones
              nombre="Cuenta"
              opciones={
                m.cuenta === 'Mixto'
                  ? ([
                      ['Banco', 'Banco'],
                      ['Efectivo', 'Efectivo'],
                      ['Mixto', 'Mixto'],
                    ] as const)
                  : ([
                      ['Banco', 'Banco'],
                      ['Efectivo', 'Efectivo'],
                    ] as const)
              }
              valor={v.cuenta}
              alCambiar={(cuenta: Cuenta) => poner({ cuenta })}
              problema={reviso ? problemas.cuenta : ''}
              ayuda={
                v.cuenta === 'Mixto' && m.efectivoMixto !== undefined ? (
                  <>
                    <Monto centavos={m.efectivoMixto} /> en efectivo
                  </>
                ) : undefined
              }
            />
          )}
          <FilaElegir
            nombre="Período"
            valor={v.periodo}
            alCambiar={(periodo) => poner({ periodo })}
            opciones={meses.sort().map((x) => [x, mayuscula(nombreMes(x))])}
          />
          <FilaElegir
            nombre="Unidad"
            valor={v.unidad}
            alCambiar={(unidad) => poner({ unidad })}
            opciones={conActual(
              datos.config.unidades.map((u) => u.nombre),
              m.unidad,
            )}
          />
          <FilaElegir
            nombre="Categoría"
            valor={v.categoria}
            alCambiar={(categoria) => poner({ categoria })}
            opciones={conActual(
              categoriasDe(datos, m.tipo).map((c) => c.nombre),
              m.categoria,
            )}
          />
          <FilaTexto
            nombre="Persona"
            valor={v.persona}
            alCambiar={(persona) => poner({ persona })}
            placeholder="Nadie"
          />
          <FilaLarga nombre="Notas" valor={v.notas} alCambiar={(notas) => poner({ notas })} />
        </Grupo>
        {partes.length > 0 && (
          <Grupo titulo="Otras partes del mismo pago">
            {partes.map((p) => (
              <Renglon
                key={p.id}
                titulo={p.estado}
                sub={`${ddmm(p.fecha)}${p.cuenta ? ` · ${p.cuenta.toLowerCase()}` : ''}`}
                cuanto={<Monto centavos={p.monto} />}
                a={`/movimientos/${p.id}`}
              />
            ))}
          </Grupo>
        )}
        {(boleta || contrato) && (
          <Grupo
            nota={
              m.montoAMano ? 'El monto se escribió a mano: ya no sigue a los cambios.' : undefined
            }
          >
            <Renglon
              titulo={boleta ? 'Ver la boleta' : 'Ver el contrato'}
              a={boleta ? `/boletas/${boleta}` : `/contratos/${contrato}`}
              flecha
            />
          </Grupo>
        )}
        {cerrados.length > 0 && (
          <Grupo
            nota={
              reviso && !enCerrado
                ? undefined
                : 'El cierre sigue igual: la diferencia se compensa con un ajuste.'
            }
          >
            <RenglonTilde
              tildado={enCerrado}
              alCambiar={setEnCerrado}
              titulo={`Cambiarlo igual en ${cerrados.map(nombreMes).join(' y ')}`}
              sub={
                reviso && !enCerrado ? 'Está cerrado: tildalo para poder guardar' : 'Mes cerrado'
              }
              tonoSub={reviso && !enCerrado ? 'rojo' : undefined}
            />
          </Grupo>
        )}
        <Pie texto="Guardar cambios" falta={avisoMovida || problemaPlan} deshabilitado={!cambio}>
          {cambio && (
            <button
              type="button"
              className={botones.plain}
              onClick={() => {
                terminar()
                volver()
              }}
            >
              Descartar
            </button>
          )}
        </Pie>
      </form>
    </Pagina>
  )
}

/** Las opciones, con la de ahora aunque ya no se use. */
export const conActual = (opciones: string[], actual: string): [string, string][] =>
  (opciones.includes(actual) || !actual ? opciones : [...opciones, actual]).map((o) => [o, o])
