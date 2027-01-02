import { type FormEvent, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import { avisar } from '../comun/avisos.ts'
import botones from '../comun/botones.module.css'
import { Confirmar } from '../comun/Confirmar.tsx'
import { campos, FilaPlata, irAlPrimerProblema, Pie } from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Plegado, Renglon, RenglonTilde } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { Nota } from '../comun/Nota.tsx'
import { useBorrador } from '../comun/useBorrador.ts'
import { nombreBoleta, porRevisarDelMes } from '../dominio/boletas.ts'
import {
  alCierre,
  cerrar,
  comparar,
  controlVigente,
  corregirCierre,
  esPasaje,
  pendientesHasta,
  porQueNoCerrar,
  primeroAbierto,
  reabrir,
  reajustar,
  sePuedeReabrir,
  textoDiferencia,
  tituloDeCierre,
} from '../dominio/cierre.ts'
import { alquileresDe, crearAlquileres, sinRenovar } from '../dominio/contratos.ts'
import {
  esCero,
  estaCerrado,
  type MesDeCaja,
  mesDeCaja,
  type PorCuenta,
  total,
} from '../dominio/cuentas.ts'
import {
  ddmm,
  esFecha,
  type Fecha,
  fechaLarga,
  type Mes,
  mayuscula,
  mesDe,
  nombreCorto,
  nombreMes,
  sumarMeses,
  venceEl,
} from '../dominio/fechas.ts'
import { deudores } from '../dominio/inicio.ts'
import { partirConcepto } from '../dominio/lista.ts'
import { conSigno, leerPlata, plataEnCampo, plataEntera } from '../dominio/plata.ts'
import { plural } from '../dominio/textos.ts'
import { Aviso, type Datos, falta, type Plan, sumar } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { SelectorMes } from '../navegacion/SelectorMes.tsx'

export function CerrarMes() {
  const datos = useDatos()
  const hoy = useHoy()
  const navegar = useNavigate()
  const { state } = useLocation()
  const { mes: pedido = '' } = useParams()
  const inicio = mesDe(datos.config.fechaInicial)
  const valido = esFecha(`${pedido}-01`) && pedido >= inicio
  // Sin pedir ninguno, el primero que falta cerrar.
  const abierto = primeroAbierto(datos)
  const mes = valido ? pedido : abierto > mesDe(hoy) ? mesDe(hoy) : abierto
  const caja = mesDeCaja(datos, mes)
  const props = { datos, hoy, mes, caja }
  return (
    <Pagina
      titulo="Cerrar mes"
      cabeza={
        <SelectorMes
          mes={mes}
          alElegir={(m) => navegar(`/cierre/${m}`, { replace: true, state })}
        />
      }
    >
      {caja.cerrado ? <Cerrado key={mes} {...props} /> : <Abierto key={mes} {...props} />}
    </Pagina>
  )
}

/** Mientras se escribe, un monto imposible no muestra nada: el motivo aparece al cerrar. */
function calcular<T>(cuenta: () => T): T | null {
  try {
    return cuenta()
  } catch (error) {
    if (error instanceof Aviso) return null
    throw error
  }
}

type Props = { datos: Datos; hoy: Fecha; mes: Mes; caja: MesDeCaja }

const Cuenta = ({ caja }: { caja: MesDeCaja }) => (
  <Grupo titulo="La cuenta del mes">
    <Renglon titulo="Empezó con" cuanto={<Monto centavos={total(caja.inicial)} />} />
    <Renglon titulo="Entró" cuanto={<Monto centavos={caja.entro} signo="siempre" />} />
    <Renglon titulo="Salió" cuanto={<Monto centavos={caja.salio} signo="gasto" />} />
    {!esCero(caja.ajustes) && (
      <Renglon titulo="Ajustes" cuanto={<Monto centavos={caja.ajustes} signo="siempre" />} />
    )}
    <Renglon
      forma="suma"
      titulo="Debería haber"
      cuanto={<Monto centavos={total(caja.esperado)} />}
    />
  </Grupo>
)

function Abierto({ datos, hoy, mes, caja }: Props) {
  const { guardarConConexion } = useGuardar()
  const control = controlVigente(datos, hoy)
  const siguiente = sumarMeses(mes, 1)
  const {
    valores: v,
    poner,
    terminar,
  } = useBorrador(
    `cierre:${mes}`,
    {
      banco: '',
      efectivo: '',
      antes: false,
      preparar: true,
    },
    `el cierre de ${nombreCorto(mes)}`,
  )
  const [reviso, setReviso] = useState(false)
  const [confirma, setConfirma] = useState<Plan>()

  const motivo = porQueNoCerrar(datos, mes, hoy)
  const banco = leerPlata(v.banco)
  const efectivo = leerPlata(v.efectivo)
  const real: PorCuenta | null = banco === null || efectivo === null ? null : { banco, efectivo }
  const noTermino = mes === mesDe(hoy)
  const deben = deudores(datos, mes, hoy)
  const sinPagar = pendientesHasta(datos, mes, 'Gasto')
  const porRevisar = porRevisarDelMes(datos, mes)
  const alFin = real && calcular(() => alCierre(datos, mes, real, hoy))
  const cuenta = alFin && comparar(alFin.real, caja.esperado)
  const pide = !real
    ? 'Falta escribir cuánto hay en el banco y en efectivo.'
    : noTermino && !v.antes
      ? `Falta tildar que lo cerrás antes de que termine ${nombreCorto(mes)}.`
      : ''

  const pedido = {
    mes,
    real: real ?? { banco: 0, efectivo: 0 },
    aunqueNoTermino: v.antes,
    preparar: v.preparar && !estaCerrado(datos, siguiente),
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setReviso(true)
    if (pide) {
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    try {
      setConfirma(cerrar(datos, pedido, hoy))
    } catch (error) {
      if (!(error instanceof Aviso)) throw error
      avisar({ texto: error.message, esError: true })
    }
  }

  if (motivo) {
    return (
      <div className={libro.pagina}>
        <Nota>{motivo}</Nota>
        <Cuenta caja={caja} />
        <Alquileres datos={datos} mes={mes} />
      </div>
    )
  }

  return (
    <form className={libro.pagina} onSubmit={enviar} noValidate>
      <div className={libro.columnas}>
        <div className={libro.columna}>
          <Cuenta caja={caja} />
          <Grupo titulo={noTermino ? 'Lo que hay de verdad' : 'Lo que hay hoy de verdad'}>
            <FilaPlata
              nombre="Banco"
              valor={v.banco}
              alCambiar={(texto) => poner({ banco: texto })}
              problema={reviso && banco === null ? 'Falta el banco (0 si no hay nada).' : ''}
              onFocus={(evento) => evento.target.select()}
            />
            <FilaPlata
              nombre="Efectivo"
              valor={v.efectivo}
              alCambiar={(texto) => poner({ efectivo: texto })}
              problema={reviso && efectivo === null ? 'Falta el efectivo (0 si no hay nada).' : ''}
              onFocus={(evento) => evento.target.select()}
            />
            {alFin && !esCero(alFin.despues) && (
              <Renglon
                titulo={`Había al terminar ${nombreCorto(mes)}`}
                sub={`Sin lo que se movió después: ${conSigno(alFin.despues)}`}
                cuanto={<Monto centavos={total(alFin.real)} />}
              />
            )}
            {cuenta && (
              <Renglon
                forma="suma"
                titulo={cuenta.total < 0 && !esCero(cuenta.total) ? 'Falta' : 'Diferencia'}
                cuanto={
                  esCero(cuenta.total) ? (
                    'Coincide'
                  ) : (
                    <Monto centavos={cuenta.total} signo="siempre" />
                  )
                }
                tono={esCero(cuenta.total) ? 'verde' : undefined}
              />
            )}
          </Grupo>
          {control && !v.banco && !v.efectivo && (
            <button
              type="button"
              className={botones.link}
              onClick={() =>
                poner({
                  banco: plataEnCampo(control.banco),
                  efectivo: plataEnCampo(control.efectivo),
                })
              }
            >
              Usar el control del {ddmm(control.fecha)}
            </button>
          )}
        </div>
        <div className={libro.columna}>
          {porRevisar.length > 0 && (
            <Grupo
              titulo="Boletas por revisar"
              nota={`Aceptalas antes: con ${nombreCorto(mes)} cerrado ya no se pueden cargar.`}
            >
              {porRevisar.map((b) => (
                <Renglon
                  key={b.id}
                  titulo={nombreBoleta(b)}
                  sub={b.vto1 && venceEl(b.vto1, hoy)}
                  cuanto={<Monto centavos={b.monto1} />}
                  a={`/boletas/${b.id}`}
                />
              ))}
            </Grupo>
          )}
          <Grupo titulo="Quedan debiendo" total={<Monto centavos={sumar(deben, (d) => d.total)} />}>
            {deben.length === 0 && <Renglon titulo="Nadie" apagado />}
            {deben.map((d) => (
              <Renglon
                key={d.persona}
                titulo={d.persona || 'Sin nombre'}
                sub={d.unidades.join(', ')}
                cuanto={<Monto centavos={d.total} />}
                a={`/cobrar/${encodeURIComponent(d.persona)}`}
              />
            ))}
          </Grupo>
          <Grupo titulo="Sin pagar" total={<Monto centavos={sumar(sinPagar, falta)} />}>
            {sinPagar.length === 0 && <Renglon titulo="Nada" apagado />}
            {sinPagar.map((m) => (
              <Renglon
                key={m.id}
                titulo={partirConcepto(m.concepto).titulo}
                sub={venceEl(m.fecha, hoy)}
                cuanto={<Monto centavos={m.monto} />}
                a={{ pathname: '/pagar', search: `?ids=${m.id}` }}
              />
            ))}
          </Grupo>
          <Alquileres datos={datos} mes={siguiente} />
        </div>
      </div>
      <Grupo>
        {!estaCerrado(datos, siguiente) && (
          <RenglonTilde
            tildado={v.preparar}
            alCambiar={(preparar) => poner({ preparar })}
            titulo={`Crear los alquileres de ${nombreCorto(siguiente)}`}
          />
        )}
        {noTermino && (
          <RenglonTilde
            tildado={v.antes}
            alCambiar={(antes) => poner({ antes })}
            titulo={`Cerrarlo antes de que termine ${nombreCorto(mes)}`}
            sub={`Lo que pagues o cobres desde hoy cuenta en ${nombreCorto(siguiente)}`}
            falta={reviso && !v.antes}
          />
        )}
      </Grupo>
      <Pie texto={tituloDeCierre(mes, pedido.preparar)} falta={pide} incompleto={Boolean(pide)} />
      {confirma && (
        <Confirmar
          titulo={`¿Cerrar ${nombreMes(mes)}?`}
          detalle={[
            `Banco ${plataEntera(pedido.real.banco)} · efectivo ${plataEntera(pedido.real.efectivo)}`,
            ...(confirma.mensaje.split(' · ').slice(1).map(mayuscula) as string[]),
            ...(deben.length
              ? [`${plural(deben.length, 'persona queda', 'personas quedan')} debiendo`]
              : []),
          ]}
          atencion={
            porRevisar.length
              ? `${porRevisar.length === 1 ? 'Queda' : 'Quedan'} ${plural(porRevisar.length, 'boleta')} por revisar de ${nombreCorto(mes)}: después de cerrar no se ${porRevisar.length === 1 ? 'puede' : 'pueden'} aceptar.`
              : undefined
          }
          accion={`Cerrar ${nombreCorto(mes)}`}
          alCerrar={() => setConfirma(undefined)}
          alConfirmar={async () => {
            const plan = await guardarConConexion((d) => cerrar(d, pedido, hoy), {
              mostrado: confirma,
            })
            if (plan) terminar()
            return Boolean(plan)
          }}
        />
      )}
    </form>
  )
}

/** Los alquileres de un mes: cuáles están y cuáles faltan crear. */
function Alquileres({ datos, mes }: { datos: Datos; mes: Mes }) {
  const { guardarConConexion } = useGuardar()
  const [ocupado, setOcupado] = useState(false)
  if (estaCerrado(datos, mes)) return null
  const lista = alquileresDe(datos, mes)
  const nuevos = lista.filter((a) => !a.ya && !a.espera)
  const terminaron = sinRenovar(datos, mes)
  if (!lista.length && !terminaron.length) return null
  async function crear() {
    setOcupado(true)
    await guardarConConexion((d) => crearAlquileres(d, mes))
    setOcupado(false)
  }
  return (
    <Grupo
      titulo={`Alquileres de ${nombreCorto(mes)}`}
      total={<Monto centavos={sumar(lista, (a) => a.monto)} />}
    >
      {lista.map((a) => (
        <Renglon
          key={a.contrato.id}
          titulo={
            a.contrato.gestiona === 'Inmobiliaria'
              ? `${a.contrato.unidad} · ${a.contrato.inquilino}`
              : a.contrato.unidad
          }
          sub={a.avisos.join(' ') || (a.ya ? 'Ya está creado' : 'Falta crearlo')}
          tonoSub={a.avisos.length ? 'naranja' : undefined}
          cuanto={<Monto centavos={a.monto} />}
          a={a.avisos.length ? `/contratos/${a.contrato.id}` : undefined}
        />
      ))}
      {terminaron.map((c) => (
        <Renglon
          key={c.id}
          titulo={`${c.unidad} · ${c.inquilino}`}
          sub={`Terminó el ${ddmm(c.salida)}: se crea cuando lo renueves`}
          tonoSub="naranja"
          a={`/contratos/${c.id}`}
        />
      ))}
      {nuevos.length > 0 && (
        <Renglon
          titulo={
            <span className={libro.accion}>
              {ocupado
                ? 'Creando…'
                : `Crear ya ${plural(nuevos.length, 'alquiler', 'alquileres')} de ${nombreCorto(mes)}`}
            </span>
          }
          alTocar={crear}
          deshabilitado={ocupado}
        />
      )}
    </Grupo>
  )
}

type Hacer = 'corregir' | 'reabrir' | 'reajustar'

function Cerrado({ datos, mes, caja }: Props) {
  const { guardarConConexion } = useGuardar()
  const [confirma, setConfirma] = useState<Hacer>()
  const [corrige, setCorrige] = useState(false)
  const real = caja.real ?? { banco: 0, efectivo: 0 }
  const [banco, setBanco] = useState(plataEnCampo(real.banco))
  const [efectivo, setEfectivo] = useState(plataEnCampo(real.efectivo))
  const nuevo = { banco: leerPlata(banco) ?? -1, efectivo: leerPlata(efectivo) ?? -1 }
  const cambio = nuevo.banco !== real.banco || nuevo.efectivo !== real.efectivo
  const ajustes = datos.ajustes.filter((a) => a.mes === mes && !esPasaje(a))
  const diferencia = comparar(real, caja.esperado).total

  const planes: Record<Hacer, (d: Datos) => Plan> = {
    corregir: (d) => corregirCierre(d, mes, nuevo),
    reabrir: (d) => reabrir(d, mes),
    reajustar: (d) => reajustar(d, mes),
  }
  const enAjuste = (a: (typeof ajustes)[number]) => `${conSigno(a.monto)} · ${a.nota || 'sin nota'}`

  function detalle(que: Hacer): string[] {
    if (que === 'reajustar') return [`Ajuste de ${conSigno(diferencia)}`]
    if (que === 'corregir') {
      return [
        `Banco: ${plataEntera(real.banco)} → ${plataEntera(nuevo.banco)}`,
        `Efectivo: ${plataEntera(real.efectivo)} → ${plataEntera(nuevo.efectivo)}`,
        ...(comparar(nuevo, real).total ? ['La diferencia va al ajuste de ese cierre.'] : []),
      ]
    }
    const p = reabrir(datos, mes)
    return [
      `Se borra lo que contaste: banco ${plataEntera(real.banco)}, efectivo ${plataEntera(real.efectivo)}`,
      ...p.borra.filter((a) => !esPasaje(a)).map((a) => `Se borra el ajuste de ${enAjuste(a)}`),
      ...p.vuelven.map(
        (x) => `${'concepto' in x ? x.concepto : x.nota} vuelve al ${ddmm(x.diaReal)}`,
      ),
      ...p.quedan.filter((a) => !esPasaje(a)).map((a) => `Queda el ajuste de ${enAjuste(a)}`),
    ]
  }
  const TITULOS: Record<Hacer, string> = {
    corregir: `Corregir ${nombreMes(mes)}`,
    reabrir: `¿Reabrir ${nombreMes(mes)}?`,
    reajustar: `Reajustar ${nombreMes(mes)}`,
  }

  return (
    <div className={libro.pagina}>
      {caja.descuadrado && (
        <>
          <Nota mal>
            Algo de {nombreCorto(mes)} cambió después de cerrarlo y ya no coincide:{' '}
            {textoDiferencia(diferencia)}.
          </Nota>
          <button
            type="button"
            className={botones.primary}
            onClick={() => setConfirma('reajustar')}
          >
            Mandar la diferencia a ajuste
          </button>
        </>
      )}
      <Grupo
        titulo="Cerrado"
        total={caja.cerradoEl && <span className={libro.sub}>el {fechaLarga(caja.cerradoEl)}</span>}
      >
        <Renglon forma="principal" titulo="Había" cuanto={<Monto centavos={total(real)} />} />
        <Renglon forma="menor" titulo="Banco" cuanto={<Monto centavos={real.banco} />} />
        <Renglon forma="menor" titulo="Efectivo" cuanto={<Monto centavos={real.efectivo} />} />
      </Grupo>
      <Cuenta caja={caja} />
      {ajustes.length > 0 && (
        <Grupo>
          <Plegado titulo={plural(ajustes.length, 'ajuste')}>
            {ajustes.map((a) => (
              <Renglon
                key={a.id}
                titulo={a.nota || 'Ajuste'}
                sub={`${ddmm(a.fecha)} · ${a.cuenta}`}
                cuanto={<Monto centavos={a.monto} signo="siempre" />}
              />
            ))}
          </Plegado>
        </Grupo>
      )}
      {corrige && !caja.descuadrado ? (
        <form
          className={campos.form}
          onSubmit={(evento) => {
            evento.preventDefault()
            if (nuevo.banco >= 0 && nuevo.efectivo >= 0) setConfirma('corregir')
          }}
        >
          <Grupo titulo="Lo que había de verdad">
            <FilaPlata
              nombre="Banco"
              valor={banco}
              alCambiar={setBanco}
              problema={nuevo.banco < 0 ? 'Falta el monto.' : ''}
            />
            <FilaPlata
              nombre="Efectivo"
              valor={efectivo}
              alCambiar={setEfectivo}
              problema={nuevo.efectivo < 0 ? 'Falta el monto.' : ''}
            />
          </Grupo>
          <Pie texto="Seguir" deshabilitado={!cambio} />
        </form>
      ) : (
        <div className={libro.botones}>
          {!caja.descuadrado && (
            <button type="button" className={botones.secondary} onClick={() => setCorrige(true)}>
              Corregir
            </button>
          )}
          {sePuedeReabrir(datos, mes) && (
            <button type="button" className={botones.danger} onClick={() => setConfirma('reabrir')}>
              Reabrir {nombreCorto(mes)}
            </button>
          )}
        </div>
      )}
      {confirma && (
        <Confirmar
          titulo={TITULOS[confirma]}
          detalle={detalle(confirma)}
          accion={confirma === 'reabrir' ? 'Reabrir' : 'Confirmar'}
          peligro={confirma === 'reabrir'}
          alCerrar={() => setConfirma(undefined)}
          alConfirmar={async () => Boolean(await guardarConConexion(planes[confirma]))}
        />
      )}
    </div>
  )
}
