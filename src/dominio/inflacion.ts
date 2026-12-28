import { etiquetaMes, type Fecha, type Mes, mesDe, sumarDias } from './fechas.ts'
import { alPeso } from './plata.ts'
import type { Alquiler } from './tipos.ts'

/** El IPC por mes, y el ICL por día, del más viejo al más nuevo. */
export type SerieIpc = Record<Mes, number>
export type SerieIcl = { fecha: Fecha; valor: number }[]

/** El ICL de un día, o el último publicado antes. */
export function iclDe(serie: SerieIcl, fecha: Fecha) {
  const punto = serie.findLast((p) => p.fecha <= fecha)
  return punto ? { ...punto, exacto: punto.fecha === fecha } : null
}

const suba = (desde: number, hasta: number) => hasta / desde - 1
/** Con un decimal. */
export const enPorcentaje = (n: number) => Math.round(n * 1000) / 10

/** Cuánto subió un alquiler contra la inflación y el ICL en el mismo tiempo. */
export function compararAlquiler(montos: Alquiler[], ipc: SerieIpc, icl: SerieIcl) {
  const primero = montos[0]
  const ultimo = montos.at(-1)
  if (!primero || !ultimo || montos.length < 2) return null
  const publicado = Object.keys(ipc).sort().at(-1) ?? ''
  const nivel = (mes: Mes) => ipc[mes > publicado ? publicado : mes]
  const base = nivel(mesDe(primero.desde))
  const final = nivel(mesDe(ultimo.desde))
  const alquiler = suba(primero.monto, ultimo.monto)
  const inflacion = base && final ? suba(base, final) : null
  const iclDesde = iclDe(icl, primero.desde)
  const iclHasta = iclDe(icl, ultimo.desde)
  return {
    desde: etiquetaMes(mesDe(primero.desde)),
    hasta: etiquetaMes(mesDe(ultimo.desde)),
    puntos: montos.map((a) => {
      const mes = mesDe(a.desde)
      const n = nivel(mes)
      return {
        mes,
        monto: a.monto,
        /** Cuánto sería si hubiera seguido a la inflación. */
        conIpc: base && n ? alPeso((primero.monto * n) / base) : null,
      }
    }),
    alquiler: enPorcentaje(alquiler),
    ipc: inflacion === null ? null : enPorcentaje(inflacion),
    icl: iclDesde && iclHasta ? enPorcentaje(suba(iclDesde.valor, iclHasta.valor)) : null,
    /** Cuánto le ganó, o perdió, a la inflación. */
    resultado: inflacion === null ? null : enPorcentaje((1 + alquiler) / (1 + inflacion) - 1),
    /** El último dato publicado es de antes del último aumento. */
    ipcHasta: mesDe(ultimo.desde) > publicado && publicado ? etiquetaMes(publicado) : null,
  }
}

// De dónde salen ---------------------------------------------------------------------------------

const pedir = async (url: string) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!r.ok) throw new Error(`Respondió ${r.status}`)
  return r.json()
}

const valido = (n: number) => Number.isFinite(n) && n > 0

/** El ICL, del Banco Central. */
export async function traerIcl(desde: Fecha, hasta: Fecha): Promise<SerieIcl> {
  const url = `https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/40?desde=${sumarDias(desde, -10)}&hasta=${hasta}&limit=3000`
  const datos = await pedir(url)
  const serie = ((datos.results?.[0]?.detalle ?? []) as { fecha: string; valor: unknown }[])
    .map((d) => ({ fecha: String(d.fecha).slice(0, 10), valor: Number(d.valor) }))
    .filter((d) => valido(d.valor))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  if (!serie.length) throw new Error('Respondió sin datos')
  return serie
}

/** El IPC nacional, del INDEC. */
export async function traerIpc(): Promise<SerieIpc> {
  const url =
    'https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26&start_date=2024-01-01&format=json&limit=500'
  const datos = await pedir(url)
  const pares = ((datos.data ?? []) as [string, unknown][])
    .map(([fecha, valor]) => [fecha.slice(0, 7), Number(valor)] as const)
    .filter(([, valor]) => valido(valor))
  if (!pares.length) throw new Error('Respondió sin datos')
  return Object.fromEntries(pares)
}
