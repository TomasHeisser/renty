import { useEffect, useState } from 'react'
import { useDatos } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Plegado, Renglon, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { esDeInmobiliaria, estaVigente } from '../dominio/contratos.ts'
import { etiquetaMes, mayuscula } from '../dominio/fechas.ts'
import {
  compararAlquiler,
  type SerieIcl,
  type SerieIpc,
  traerIcl,
  traerIpc,
} from '../dominio/inflacion.ts'
import { historialDe } from '../dominio/montos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { Lineas } from './Lineas.tsx'

type Series = { ipc: SerieIpc; icl: SerieIcl; fallo: string[] }
// Cambian una vez por día o por mes: alcanza con pedirlas una vez por apertura.
let guardadas: { desde: string; series: Series } | undefined

const pct = (n: number | null) =>
  n === null ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('es-AR')}%`

export function Inflacion() {
  const datos = useDatos()
  const hoy = useHoy()
  const [vuelta, setVuelta] = useState(0)
  const [series, setSeries] = useState<Series>()
  const contratos = datos.contratos
    .filter((c) => estaVigente(c, hoy))
    .map((c) => ({ c, montos: historialDe(datos, c.id) }))
    .filter((x) => x.montos.length > 1)
    .sort((a, b) => a.c.orden - b.c.orden)
  const desde = contratos.map((x) => x.montos[0]?.desde ?? hoy).sort()[0] ?? hoy

  // biome-ignore lint/correctness/useExhaustiveDependencies: `vuelta` es Probar de nuevo.
  useEffect(() => {
    if (guardadas && guardadas.desde <= desde && !guardadas.series.fallo.length) {
      setSeries(guardadas.series)
      return
    }
    let sigue = true
    setSeries(undefined)
    Promise.allSettled([traerIpc(), traerIcl(desde, hoy)]).then(([ipc, icl]) => {
      const nuevas: Series = {
        ipc: ipc.status === 'fulfilled' ? ipc.value : {},
        icl: icl.status === 'fulfilled' ? icl.value : [],
        fallo: [
          ...(ipc.status === 'rejected' ? ['la inflación (INDEC)'] : []),
          ...(icl.status === 'rejected' ? ['el ICL (Banco Central)'] : []),
        ],
      }
      guardadas = { desde, series: nuevas }
      if (sigue) setSeries(nuevas)
    })
    return () => {
      sigue = false
    }
  }, [desde, hoy, vuelta])

  return (
    <Pagina titulo="Alquileres e inflación">
      <div className={libro.pagina}>
        {contratos.length === 0 && (
          <Vacio>Hace falta un alquiler con al menos un aumento cargado.</Vacio>
        )}
        {!series && contratos.length > 0 && (
          <p className={libro.texto} role="status">
            Buscando la inflación y el ICL…
          </p>
        )}
        {series && series.fallo.length > 0 && (
          <Vacio>
            <p>No se pudo consultar {series.fallo.join(' ni ')}.</p>
            <button
              type="button"
              className={botones.secondary}
              onClick={() => setVuelta(vuelta + 1)}
            >
              Probar de nuevo
            </button>
          </Vacio>
        )}
        {series && (
          <div className={libro.columnas}>
            {contratos.map(({ c, montos }) => {
              const r = compararAlquiler(montos, series.ipc, series.icl)
              if (!r) return null
              const gana = r.resultado !== null && r.resultado >= 0
              return (
                <Grupo
                  key={c.id}
                  titulo={esDeInmobiliaria(c) ? `${c.unidad} · ${c.inquilino}` : c.unidad}
                  nota={r.ipcHasta ? `El último dato de inflación es de ${r.ipcHasta}.` : undefined}
                >
                  <Renglon
                    titulo={
                      r.resultado === null
                        ? `Subió ${pct(r.alquiler)}`
                        : gana
                          ? 'Le ganó a la inflación'
                          : 'Perdió contra la inflación'
                    }
                    sub={`${mayuscula(r.desde)} a ${r.hasta}`}
                    cuanto={r.resultado === null ? undefined : pct(r.resultado)}
                    tono={r.resultado === null ? undefined : gana ? 'verde' : 'rojo'}
                  />
                  <Lineas
                    puntos={r.puntos.map((p) => ({
                      etiqueta: mayuscula(etiquetaMes(p.mes)),
                      valores: [p.monto, p.conIpc],
                    }))}
                    series={['Alquiler', 'Con la inflación']}
                  />
                  <Renglon forma="menor" titulo="Alquiler" cuanto={pct(r.alquiler)} />
                  <Renglon forma="menor" titulo="Inflación (IPC)" cuanto={pct(r.ipc)} />
                  <Renglon forma="menor" titulo="ICL" cuanto={pct(r.icl)} />
                  <Plegado titulo="Ver los números">
                    <table className={libro.tabla}>
                      <thead>
                        <tr>
                          <th scope="col">Desde</th>
                          <th scope="col" className={libro.numero}>
                            Alquiler
                          </th>
                          <th scope="col" className={libro.numero}>
                            Con la inflación
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.puntos.map((p) => (
                          <tr key={p.mes}>
                            <td>{mayuscula(etiquetaMes(p.mes))}</td>
                            <td className={libro.numero}>
                              <Monto centavos={p.monto} />
                            </td>
                            <td className={libro.numero}>
                              {p.conIpc === null ? '—' : <Monto centavos={p.conIpc} />}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Plegado>
                </Grupo>
              )
            })}
          </div>
        )}
      </div>
    </Pagina>
  )
}
