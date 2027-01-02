import { type FormEvent, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useAlmacen, useDatos, useGuardar } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import {
  campos,
  FilaFecha,
  FilaPlata,
  FilaTexto,
  irAlPrimerProblema,
  Pie,
} from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Plegado, Renglon, RenglonTilde, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { Nota } from '../comun/Nota.tsx'
import { useBorrador } from '../comun/useBorrador.ts'
import {
  aceptar,
  type BoletaCompleta,
  type CamposBoleta,
  corregirBoleta,
  descartar,
  estaCompleta,
  movimientosDeBoleta,
  nombreBoleta,
  type Previa,
  porQueNo,
  previa,
  problemasDeBoleta,
  tieneOjo,
  tienePdf,
} from '../dominio/boletas.ts'
import { ddmm, mayuscula, mesDe, nombreMes } from '../dominio/fechas.ts'
import { partirConcepto } from '../dominio/lista.ts'
import { esIlegible, leerPlataExacta, NO_SE_ENTIENDE, plataEnCampo } from '../dominio/plata.ts'
import { Aviso, type Boleta, CASA, type Datos, DEPTOS, hecho } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { desdeAca, useVolver } from '../navegacion/Volver.tsx'
import { grupos } from './Boletas.tsx'
import { subirPdf } from './subir.ts'

const textoDelLink = (b: Boleta) =>
  tienePdf(b) ? 'Ver el PDF' : b.servicio === 'Luz' ? 'Abrir en la EPE' : 'Abrir el mail'

export function UnaBoleta() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const datos = useDatos()
  const boleta = datos.boletas.find((b) => b.id === id)
  if (!boleta || boleta.estado === 'descartada') {
    return (
      <Pagina titulo="Boleta" volver="/boletas">
        <Vacio>Esa boleta ya no está.</Vacio>
      </Pagina>
    )
  }
  if (params.has('corregir')) return <Corregir key={boleta.id} b={boleta} />
  if (boleta.estado === 'cargada') return <YaCargada b={boleta} datos={datos} />
  const juntas = grupos(datos.boletas.filter((b) => b.estado === 'porRevisar'))
  return <PorAceptar cuotas={juntas.find((g) => g.includes(boleta)) ?? [boleta]} datos={datos} />
}

const Corregible = ({ b, texto = 'Corregir' }: { b: Boleta; texto?: string }) => (
  <Link
    to={`/boletas/${b.id}?corregir`}
    state={desdeAca}
    className={`${botones.secondary} pressable`}
  >
    {texto}
  </Link>
)

function DatosDeBoleta({ b }: { b: Boleta }) {
  return (
    <>
      {b.desde && b.hasta && (
        <Renglon
          titulo="Consumo"
          cuanto={`${b.periodoEstimado ? 'aprox. ' : ''}${ddmm(b.desde)} al ${ddmm(b.hasta)}`}
          estado={b.consumo ? `${b.consumo} ${b.servicio === 'Luz' ? 'kWh' : 'm³'}` : undefined}
        />
      )}
      {b.vto1 && (
        <Renglon
          titulo={`Hasta el ${ddmm(b.vto1)}`}
          cuanto={<Monto centavos={b.monto1} exacto />}
        />
      )}
      {b.vto2 && (
        <Renglon
          titulo={`Hasta el ${ddmm(b.vto2)}`}
          cuanto={<Monto centavos={b.monto2} exacto />}
        />
      )}
      {b.fijo > 0 && (
        <Renglon titulo="De eso, cargo fijo" cuanto={<Monto centavos={b.fijo} exacto />} />
      )}
    </>
  )
}

/** Quién paga cada parte. En el gas, tocando se ve de dónde sale. */
function Reparto({ p, detalle }: { p: Previa; detalle?: boolean }) {
  const pagan = Object.entries(p.partes)
  return (
    <>
      <Renglon
        titulo="Se registra como gasto"
        sub="Por el último vencimiento, al mil de arriba"
        cuanto={<Monto centavos={p.reparto.gasto} />}
      />
      {pagan.flatMap(([unidad, partes]) =>
        partes
          .filter((x) => !x.estimado)
          .map((x) => (
            <Renglon
              key={`${unidad}-${x.inquilino}`}
              titulo={x.inquilino}
              sub={[
                unidad,
                x.dias < p.dias && `${x.dias} de ${p.dias} días`,
                detalle && p.gas && `${p.gas.unidades[unidad]?.pctConsumo}% del consumo`,
              ]
                .filter(Boolean)
                .join(' · ')}
              cuanto={<Monto centavos={x.monto} />}
            />
          )),
      )}
      <Renglon forma="suma" titulo="Paga la casa" cuanto={<Monto centavos={p.reparto.casa} />} />
    </>
  )
}

const calcular = (b: BoletaCompleta, datos: Datos, pct?: Record<string, number>) => {
  try {
    return { p: previa(b, datos, pct), problema: '' }
  } catch (error) {
    if (!(error instanceof Aviso)) throw error
    return { p: null, problema: error.message }
  }
}

function PorAceptar({ cuotas, datos }: { cuotas: Boleta[]; datos: Datos }) {
  const { guardar, guardarConConexion } = useGuardar()
  const volver = useVolver('/boletas')
  const almacen = useAlmacen()
  const archivo = useRef<HTMLInputElement>(null)
  const [aunque, setAunque] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [reviso, setReviso] = useState(false)
  // Los % del consumo escritos a mano, solo para esta boleta.
  const [pct, setPct] = useState<Record<string, string>>({})
  const primera = cuotas[0] as Boleta

  const manual = useMemo(() => {
    const puestos = Object.entries(pct).filter(([, v]) => v.trim() !== '')
    if (!puestos.length) return undefined
    return Object.fromEntries(puestos.map(([u, v]) => [u, Number(v.replace(',', '.'))]))
  }, [pct])
  const vistas = cuotas.map((b) => ({
    b,
    completa: estaCompleta(b),
    motivo: estaCompleta(b) ? porQueNo(b, datos) : '',
    ...(estaCompleta(b) ? calcular(b, datos, manual) : { p: null, problema: '' }),
  }))
  const seCargan = vistas.filter((v) => v.completa && !v.motivo)
  const avisos = [...new Set(vistas.flatMap((v) => (v.motivo ? [] : (v.p?.avisos ?? []))))]
  const mal = [
    ...new Set(vistas.flatMap((v) => (v.motivo ? [] : [v.problema, ...(v.p?.bloqueos ?? [])]))),
  ].filter(Boolean)
  const notas = [...new Set(cuotas.filter((b) => !b.faltaPdf && !tieneOjo(b)).map((b) => b.notas))]
  const confirmar = [...new Set(seCargan.flatMap((v) => v.p?.confirmar ?? []))]
  const listo = vistas.every((v) => v.completa) && seCargan.length > 0 && mal.length === 0
  const gas = seCargan[0]?.p?.gas

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (confirmar.length > 0 && !aunque) {
      setReviso(true)
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    const opciones = {
      aunqueNoCoincida: aunque,
      ...(manual && { pctManual: Object.fromEntries(cuotas.map((b) => [b.id, manual])) }),
    }
    const ids = cuotas.map((b) => b.id)
    setOcupado(true)
    let mostrado: ReturnType<typeof aceptar> | undefined
    try {
      mostrado = aceptar(datos, ids, opciones)
    } catch (error) {
      if (!(error instanceof Aviso)) throw error
    }
    const plan = await guardarConConexion(
      (d) => aceptar(d, ids, opciones),
      mostrado && { mostrado },
    )
    setOcupado(false)
    if (plan) volver()
  }

  return (
    <Pagina titulo={nombreBoleta(primera)} sub="Por revisar" volver="/boletas">
      <form className={campos.form} onSubmit={enviar}>
        {primera.faltaPdf && (
          <Nota>
            Para cargarla hace falta el PDF: {primera.notas || 'el mail no trae todos los datos.'}
          </Nota>
        )}
        {vistas.map(({ b, p, motivo, completa }) => (
          <Grupo
            key={b.id}
            titulo={cuotas.length > 1 ? `Cuota ${b.cuota || ddmm(b.vto1)}` : 'La boleta'}
            nota={motivo && `No se va a cargar: ${motivo}.`}
          >
            <DatosDeBoleta b={b} />
            {completa && p && !motivo && <Reparto p={p} detalle />}
          </Grupo>
        ))}
        {gas && (
          <Grupo>
            <Plegado titulo="Cambiar los % del consumo" abierto={Boolean(manual)}>
              {DEPTOS.map((unidad) => (
                <FilaTexto
                  key={unidad}
                  nombre={unidad}
                  inputMode="decimal"
                  placeholder={`${gas.unidades[unidad]?.pctConsumo ?? 0}%`}
                  valor={pct[unidad] ?? ''}
                  alCambiar={(valor) => setPct({ ...pct, [unidad]: valor.replace(/[^\d.,]/g, '') })}
                />
              ))}
              <Renglon titulo={CASA} cuanto={`${gas.unidades[CASA]?.pctConsumo ?? 0}%`} apagado />
            </Plegado>
          </Grupo>
        )}
        {mal.map((texto) => (
          <Nota key={texto} mal>
            {texto}
          </Nota>
        ))}
        {[...notas.filter(Boolean), ...avisos].map((texto) => (
          <Nota key={texto}>{texto}</Nota>
        ))}
        {confirmar.length > 0 && (
          <Grupo>
            <RenglonTilde
              tildado={aunque}
              alCambiar={setAunque}
              titulo="Aceptar igual"
              sub={confirmar.join(' ')}
              falta={reviso && !aunque}
            />
          </Grupo>
        )}
        <div className={libro.botones}>
          {cuotas.map((b) => (
            <Corregible
              key={b.id}
              b={b}
              texto={cuotas.length > 1 ? `Corregir la del ${ddmm(b.vto1)}` : 'Corregir'}
            />
          ))}
          {!tienePdf(primera) && (
            <button
              type="button"
              className={botones.secondary}
              onClick={() => archivo.current?.click()}
            >
              Subir el PDF
            </button>
          )}
          {primera.link && (
            <a className={botones.secondary} href={primera.link} target="_blank" rel="noreferrer">
              {textoDelLink(primera)}
            </a>
          )}
          <input
            ref={archivo}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            aria-label="Elegir el PDF"
            onChange={(evento) => {
              subirPdf(almacen, evento.target.files ?? [])
              evento.target.value = ''
            }}
          />
        </div>
        <Pie texto="Aceptar y cargar" deshabilitado={!listo} ocupado={ocupado}>
          <button
            type="button"
            className={botones.plain}
            disabled={ocupado}
            onClick={() => {
              const ids = cuotas.map((b) => b.id)
              if (guardar((d) => descartar(d, ids))) volver()
            }}
          >
            Descartar
          </button>
        </Pie>
      </form>
    </Pagina>
  )
}

function YaCargada({ b, datos }: { b: Boleta; datos: Datos }) {
  const hoy = useHoy()
  const almacen = useAlmacen()
  const archivo = useRef<HTMLInputElement>(null)
  const movs = movimientosDeBoleta(datos, b.id)
  const estado = (m: (typeof movs)[number]) =>
    m.estado === 'Pendiente' && m.fecha < hoy
      ? m.tipo === 'Ingreso'
        ? 'Debe'
        : 'Vencida'
      : m.estado
  return (
    <Pagina
      titulo={nombreBoleta(b)}
      sub={[b.vto1 && mayuscula(nombreMes(mesDe(b.vto1))), b.cuota && `cuota ${b.cuota}`]
        .filter(Boolean)
        .join(' · ')}
      volver="/boletas"
    >
      <div className={libro.pagina}>
        <Grupo titulo="La boleta">
          <DatosDeBoleta b={b} />
        </Grupo>
        <Grupo titulo="En Movimientos">
          {movs.map((m) => (
            <Renglon
              key={m.id}
              titulo={m.tipo === 'Gasto' ? partirConcepto(m.concepto).titulo : m.persona}
              sub={m.tipo === 'Gasto' ? 'Lo que pagás vos' : m.unidad}
              cuanto={<Monto centavos={m.monto} {...(m.tipo === 'Gasto' && { signo: 'gasto' })} />}
              tono={hecho(m) && m.tipo === 'Ingreso' ? 'verde' : undefined}
              estado={estado(m)}
              tonoEstado={['Debe', 'Vencida'].includes(estado(m)) ? 'rojo' : undefined}
              tachado={m.estado === 'Anulado'}
              a={`/movimientos/${m.id}`}
            />
          ))}
          {b.reparto && (
            <Renglon
              forma="suma"
              titulo="Paga la casa"
              cuanto={<Monto centavos={b.reparto.casa} />}
            />
          )}
        </Grupo>
        {b.notas && <p className={libro.texto}>{b.notas}</p>}
        <div className={libro.botones}>
          <Corregible b={b} />
          {b.link && (
            <a className={botones.secondary} href={b.link} target="_blank" rel="noreferrer">
              {textoDelLink(b)}
            </a>
          )}
          {!tienePdf(b) && (
            <button
              type="button"
              className={botones.secondary}
              onClick={() => archivo.current?.click()}
            >
              Subir el PDF
            </button>
          )}
          <input
            ref={archivo}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            aria-label="Elegir el PDF"
            onChange={(evento) => {
              subirPdf(almacen, evento.target.files ?? [])
              evento.target.value = ''
            }}
          />
        </div>
      </div>
    </Pagina>
  )
}

function Corregir({ b }: { b: Boleta }) {
  const datos = useDatos()
  const { guardarConConexion } = useGuardar()
  const volver = useVolver(`/boletas/${b.id}`)
  const enCampo = (n: number) => (n > 0 ? plataEnCampo(n) : '')
  const inicial = {
    vto1: b.vto1,
    monto1: enCampo(b.monto1),
    vto2: b.vto2,
    monto2: enCampo(b.monto2),
    desde: b.desde,
    hasta: b.hasta,
    consumo: b.consumo === null ? '' : String(b.consumo).replace('.', ','),
    fijo: enCampo(b.fijo),
  }
  const {
    valores: v,
    poner,
    cambio,
    terminar,
  } = useBorrador(`boleta:${b.id}`, inicial, `la corrección de ${nombreBoleta(b)}`)
  const [reviso, setReviso] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  const monto = (texto: string) => leerPlataExacta(texto) ?? 0
  const consumo = v.consumo.trim() ? Number(v.consumo.replace(/\./g, '').replace(',', '.')) : null
  const nuevos: CamposBoleta = {
    vto1: v.vto1,
    monto1: monto(v.monto1),
    vto2: v.vto2,
    monto2: monto(v.monto2),
    desde: v.desde,
    hasta: v.hasta,
    consumo: Number.isFinite(consumo) ? consumo : b.consumo,
    fijo: monto(v.fijo),
  }
  const p = problemasDeBoleta(nuevos, b, datos.config.fechaInicial)
  for (const campo of ['monto1', 'monto2', 'fijo'] as const) {
    if (esIlegible(v[campo])) p[campo] = NO_SE_ENTIENDE
  }
  if (Number.isNaN(consumo)) p.consumo = 'No se entiende el consumo.'
  const ver = (campo: keyof CamposBoleta) => (reviso ? p[campo] : '')

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setReviso(true)
    if (Object.keys(p).length > 0) {
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    setOcupado(true)
    const plan = await guardarConConexion((d) => corregirBoleta(d, b.id, nuevos))
    setOcupado(false)
    if (!plan) return
    terminar()
    volver()
  }

  return (
    <Pagina
      titulo={`Corregir ${nombreBoleta(b).toLowerCase()}`}
      volver={`/boletas/${b.id}`}
      sub={b.cuota && `Cuota ${b.cuota}`}
    >
      <form className={campos.form} onSubmit={enviar} noValidate>
        <Grupo>
          <FilaFecha
            nombre="1er vencimiento"
            valor={v.vto1}
            alCambiar={(vto1) => poner({ vto1 })}
            problema={ver('vto1')}
          />
          <FilaPlata
            nombre="Monto"
            exacto
            valor={v.monto1}
            alCambiar={(monto1) => poner({ monto1 })}
            problema={ver('monto1')}
          />
          <FilaFecha
            nombre="2do vencimiento"
            valor={v.vto2}
            alCambiar={(vto2) => poner({ vto2 })}
            problema={ver('vto2')}
          />
          <FilaPlata
            nombre="Monto"
            exacto
            valor={v.monto2}
            alCambiar={(monto2) => poner({ monto2 })}
            problema={ver('monto2')}
            placeholder="No tiene"
          />
        </Grupo>
        <Grupo titulo="Consumo">
          <FilaFecha
            nombre="Desde"
            valor={v.desde}
            alCambiar={(desde) => poner({ desde })}
            problema={ver('desde')}
          />
          <FilaFecha
            nombre="Hasta"
            valor={v.hasta}
            alCambiar={(hasta) => poner({ hasta })}
            problema={ver('hasta')}
          />
          {b.servicio !== 'Internet' && (
            <FilaTexto
              nombre={b.servicio === 'Luz' ? 'kWh' : 'm³'}
              inputMode="decimal"
              valor={v.consumo}
              alCambiar={(texto) => poner({ consumo: texto.replace(/[^\d.,]/g, '') })}
              problema={ver('consumo')}
            />
          )}
          {b.servicio === 'Gas' && (
            <FilaPlata
              nombre="Cargo fijo con impuestos"
              exacto
              valor={v.fijo}
              alCambiar={(fijo) => poner({ fijo })}
              problema={ver('fijo')}
            />
          )}
        </Grupo>
        <Pie
          texto="Guardar"
          ocupado={ocupado}
          deshabilitado={!cambio}
          falta={b.estado === 'cargada' ? 'Lo que ya se pagó o se cobró no cambia.' : undefined}
        />
      </form>
    </Pagina>
  )
}
