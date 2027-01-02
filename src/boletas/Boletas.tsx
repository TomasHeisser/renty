import { IconFileUpload, IconMailSearch } from '@tabler/icons-react'
import { type DragEvent, useRef, useState } from 'react'
import type { Pedido } from '../almacen/almacen.ts'
import { useAlmacen, useDatos, useFoto } from '../almacen/contexto.tsx'
import { avisar } from '../comun/avisos.ts'
import botones from '../comun/botones.module.css'
import { useHoy, useMes } from '../comun/dia.ts'
import { haceCuanto } from '../comun/hace.ts'
import { IconoCategoria } from '../comun/Icono.tsx'
import { Grupo, libro, Plegado, Renglon, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { estaCompleta, nombreBoleta, tienePdf } from '../dominio/boletas.ts'
import { ddmm, type Fecha, mesDe, nombreCorto, nombreMes, venceEl } from '../dominio/fechas.ts'
import { plural } from '../dominio/textos.ts'
import { type Boleta, type Datos, sumar } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { usePanel } from '../navegacion/panel.ts'
import { MesElegido } from '../navegacion/SelectorMes.tsx'
import { revisar, useAceptar } from './aceptar.ts'
import styles from './Boletas.module.css'
import { subirPdf } from './subir.ts'

export function Boletas() {
  const datos = useDatos()
  const mes = useMes()
  const hoy = useHoy()
  const almacen = useAlmacen()
  const archivo = useRef<HTMLInputElement>(null)
  const [encima, setEncima] = useState(false)

  const porRevisar = grupos(datos.boletas.filter((b) => b.estado === 'porRevisar'))
  const delMes = datos.boletas
    .filter((b) => b.estado === 'cargada' && b.vto1 && mesDe(b.vto1) === mes)
    .sort((a, b) => a.vto1.localeCompare(b.vto1))
  const sinPdf = datos.boletas
    .filter((b) => b.estado === 'cargada' && !tienePdf(b) && b.vto1)
    .sort((a, b) => b.vto1.localeCompare(a.vto1))

  const conArchivos = (evento: DragEvent) => evento.dataTransfer.types.includes('Files')

  return (
    <Pagina titulo="Boletas" cabeza={<MesElegido />}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: soltar un archivo es un atajo del botón. */}
      <div
        className={`${libro.pagina} ${styles.pagina}`}
        data-encima={encima || undefined}
        onDragOver={(evento) => {
          if (!conArchivos(evento)) return
          evento.preventDefault()
          setEncima(true)
        }}
        onDragLeave={(evento) => {
          if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) setEncima(false)
        }}
        onDrop={(evento) => {
          if (!conArchivos(evento)) return
          evento.preventDefault()
          setEncima(false)
          subirPdf(almacen, evento.dataTransfer.files)
        }}
      >
        <div className={styles.arriba}>
          <BuscarBoletas />
          <button type="button" className={styles.accion} onClick={() => archivo.current?.click()}>
            <IconFileUpload aria-hidden="true" size={20} />
            Subir PDF
          </button>
          <input
            ref={archivo}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            hidden
            aria-label="Elegir los PDF"
            onChange={(evento) => {
              subirPdf(almacen, evento.target.files ?? [])
              evento.target.value = ''
            }}
          />
        </div>
        <EnCurso />
        {porRevisar.length > 0 && (
          <Grupo titulo="Por revisar">
            {porRevisar.map((cuotas) => (
              <PorRevisar key={cuotas[0]?.id} cuotas={cuotas} datos={datos} />
            ))}
          </Grupo>
        )}
        <Grupo
          titulo={`Vencen en ${nombreCorto(mes)}`}
          total={<Monto centavos={sumar(delMes, (b) => b.reparto?.gasto ?? 0)} />}
        >
          {delMes.length === 0 && (
            <Renglon titulo={`Ninguna boleta en ${nombreMes(mes)}`} apagado />
          )}
          {delMes.map((b) => (
            <Cargada key={b.id} b={b} datos={datos} hoy={hoy} />
          ))}
        </Grupo>
        {sinPdf.length > 0 && (
          <Grupo>
            <Plegado titulo={plural(sinPdf.length, 'boleta sin PDF', 'boletas sin PDF')}>
              {sinPdf.map((b) => (
                <Renglon
                  key={b.id}
                  titulo={nombreBoleta(b)}
                  sub={`${venceEl(b.vto1, hoy)} · ${nombreMes(mesDe(b.vto1))}`}
                  a={`/boletas/${b.id}`}
                  apagado
                />
              ))}
            </Plegado>
          </Grupo>
        )}
        {datos.boletas.length === 0 && (
          <Vacio>Las boletas que llegan al mail aparecen acá solas.</Vacio>
        )}
      </div>
    </Pagina>
  )
}

/** Las cuotas del mismo mail o PDF, juntas. */
export function grupos(boletas: Boleta[]): Boleta[][] {
  const porGrupo = new Map<string, Boleta[]>()
  for (const b of boletas) {
    const clave = b.grupo || b.id
    porGrupo.set(clave, [...(porGrupo.get(clave) ?? []), b])
  }
  return [...porGrupo.values()]
    .map((g) => g.sort((a, b) => a.vto1.localeCompare(b.vto1) || a.cuota.localeCompare(b.cuota)))
    .sort((a, b) => (a[0]?.recibida ?? '').localeCompare(b[0]?.recibida ?? ''))
}

function PorRevisar({ cuotas, datos }: { cuotas: Boleta[]; datos: Datos }) {
  const { ocupado, aceptarlas } = useAceptar(datos)
  const { abierto } = usePanel()
  const primera = cuotas[0]
  if (!primera) return null
  const { seCargan, directo } = revisar(cuotas, datos)
  const completas = cuotas.every(estaCompleta)
  const vence = cuotas.map((b) => ddmm(b.vto1)).filter(Boolean)
  const renglon = (
    <Renglon
      icono={<IconoCategoria de={primera.servicio} />}
      titulo={nombreBoleta(primera)}
      sub={[
        vence.length ? `Vence el ${vence.join(' y el ')}` : '',
        completas ? '' : primera.faltaPdf ? 'falta el PDF' : 'faltan datos',
      ]
        .filter(Boolean)
        .join(' · ')}
      tonoSub={completas ? undefined : 'naranja'}
      cuanto={primera.monto1 > 0 ? <Monto centavos={sumar(cuotas, (b) => b.monto1)} /> : undefined}
      a={`/boletas/${primera.id}`}
      flecha
    />
  )
  // Abierta al lado, el botón ya está ahí.
  if (!directo || abierto === `/boletas/${primera.id}`) return renglon
  const plata = (unidad: string, cuanto: number) => [unidad, cuanto] as const
  const partes = new Map<string, number>()
  for (const [quien, monto] of seCargan.flatMap(({ p }) =>
    Object.entries(p?.partes ?? {}).flatMap(([unidad, suyas]) =>
      suyas.filter((x) => !x.estimado).map((x) => plata(`${x.inquilino} · ${unidad}`, x.monto)),
    ),
  )) {
    partes.set(quien, (partes.get(quien) ?? 0) + monto)
  }
  const suma = (cual: 'gasto' | 'casa') => sumar(seCargan, ({ p }) => p?.reparto[cual] ?? 0)
  return (
    <>
      {renglon}
      <div className={styles.revisar}>
        <dl className={styles.reparto}>
          {[
            plata('Se registra como gasto', suma('gasto')),
            ...partes,
            plata('Paga la casa', suma('casa')),
          ].map(([quien, monto]) => (
            <div key={quien}>
              <dt>{quien}</dt>
              <dd>
                <Monto centavos={monto} />
              </dd>
            </div>
          ))}
        </dl>
        <button
          type="button"
          className={`${botones.primary} pressable`}
          disabled={ocupado}
          aria-busy={ocupado || undefined}
          aria-label={`Aceptar y cargar ${nombreBoleta(primera)}`}
          onClick={() => aceptarlas(cuotas)}
        >
          {ocupado ? 'Guardando…' : 'Aceptar y cargar'}
        </button>
      </div>
    </>
  )
}

function Cargada({ b, datos, hoy }: { b: Boleta; datos: Datos; hoy: Fecha }) {
  const { estado, tono } = estadoDelGasto(b, datos, hoy)
  return (
    <Renglon
      icono={<IconoCategoria de={b.servicio} />}
      titulo={nombreBoleta(b)}
      sub={[venceEl(b.vto1, hoy), b.cuota && `cuota ${b.cuota}`].filter(Boolean).join(' · ')}
      cuanto={<Monto centavos={b.reparto?.gasto ?? b.monto1} />}
      estado={estado}
      tonoEstado={tono}
      a={`/boletas/${b.id}`}
    />
  )
}

export function estadoDelGasto(b: Boleta, datos: Datos, hoy: Fecha) {
  const partes = datos.movimientos.filter(
    (m) => m.vinculo?.de === 'boleta' && m.vinculo.id === b.id && m.vinculo.parte === 'gasto',
  )
  const pendiente = partes.find((m) => m.estado === 'Pendiente')
  if (pendiente) {
    return pendiente.fecha < hoy
      ? { estado: 'Vencida', tono: 'rojo' as const }
      : { estado: 'Pendiente', tono: undefined }
  }
  return { estado: partes[0]?.estado === 'Anulado' ? 'Anulada' : 'Pagada', tono: undefined }
}

function BuscarBoletas() {
  const almacen = useAlmacen()
  const { pedidos, servicio } = useFoto()
  const buscando = pedidos.some((p) => p.tipo === 'buscar' && p.estado === 'pendiente')
  async function buscar() {
    try {
      await almacen.pedir({ tipo: 'buscar' })
    } catch (error) {
      avisar({
        texto: error instanceof Error ? error.message : 'No se pudo pedir. Probá de nuevo.',
        esError: true,
      })
    }
  }
  return (
    <>
      <button type="button" className={styles.accion} disabled={buscando} onClick={buscar}>
        <IconMailSearch aria-hidden="true" size={20} />
        {buscando ? 'Buscando…' : 'Buscar en el mail'}
      </button>
      <p className={styles.estado} role="status">
        {buscando
          ? 'Tarda uno o dos minutos. Podés seguir usando la app.'
          : servicio.mail
            ? `Revisado ${haceCuanto(servicio.mail.cuando)}: ${servicio.mail.texto}`
            : 'El mail se revisa solo cada hora.'}
      </p>
    </>
  )
}

const DIA = 86_400_000

/** Los PDF que se mandaron: en qué quedó cada uno. */
function EnCurso() {
  const { pedidos } = useFoto()
  const pdf = pedidos.filter((p) => p.tipo === 'pdf' && Date.now() - p.creado < DIA)
  if (pdf.length === 0) return null
  return (
    <Grupo titulo="PDF enviados">
      {pdf.map((p) => (
        <Renglon
          key={p.id}
          titulo={p.nombre ?? 'PDF'}
          sub={textoPedido(p)}
          tonoSub={p.estado === 'error' ? 'rojo' : undefined}
        />
      ))}
    </Grupo>
  )
}

const textoPedido = (p: Pedido) =>
  p.estado === 'pendiente' ? 'Leyéndolo: tarda uno o dos minutos' : (p.respuesta ?? 'Listo')
