import { IconPrinter } from '@tabler/icons-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useDatos } from '../almacen/contexto.tsx'
import { FilaElegir, Opciones } from '../comun/campos.tsx'
import { useHoy, useMes } from '../comun/dia.ts'
import { Grupo, libro, Plegado, Renglon } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { type Mes, mayuscula, mesDe, nombreCorto, nombreMes } from '../dominio/fechas.ts'
import {
  mesesConDatos,
  type Renglon as RenglonResumen,
  resumenDelAnio,
  resumenDelMes,
} from '../dominio/resumen.ts'
import { type Datos, sumar } from '../dominio/tipos.ts'
import { Categorias } from '../inicio/Inicio.tsx'
import paginaStyles from '../navegacion/Pagina.module.css'
import { Pagina } from '../navegacion/Pagina.tsx'
import { SelectorMes } from '../navegacion/SelectorMes.tsx'
import styles from './Resumen.module.css'

type Vista = 'mes' | 'anio'

export function Resumen() {
  const datos = useDatos()
  const hoy = useHoy()
  const [params, setParams] = useSearchParams()
  const vista: Vista = params.get('ver') === 'anio' ? 'anio' : 'mes'
  const actual = useMes()
  // Lo que se mira acá no cambia el mes de las otras pantallas: puede ser uno del historial.
  const [mes, setMes] = useState<Mes>(actual)
  const anios = [...new Set(mesesConDatos(datos, mesDe(hoy)).map((m) => m.slice(0, 4)))]
  const [anio, setAnio] = useState(anios[0] ?? hoy.slice(0, 4))

  return (
    <Pagina
      titulo={vista === 'mes' ? `Resumen de ${nombreMes(mes)}` : `Resumen de ${anio}`}
      cabeza={
        vista === 'mes' ? (
          <SelectorMes mes={mes} alElegir={setMes} conHistorial />
        ) : (
          <p className={styles.anio} aria-hidden="true">
            {anio}
          </p>
        )
      }
      acciones={
        <button
          type="button"
          className={`${paginaStyles.accion} ${styles.noSeImprime} pressable`}
          aria-label="Imprimir o guardar en PDF"
          onClick={() => window.print()}
        >
          <IconPrinter aria-hidden="true" size={20} />
        </button>
      }
    >
      <div className={libro.pagina}>
        <div className={`${styles.vista} ${styles.noSeImprime}`}>
          <Opciones<Vista>
            nombre="Qué resumen"
            opciones={[
              ['mes', 'Por mes'],
              ['anio', 'Por año'],
            ]}
            valor={vista}
            alCambiar={(v) => setParams(v === 'anio' ? { ver: 'anio' } : {}, { replace: true })}
          />
        </div>
        {vista === 'anio' && anios.length > 1 && (
          <div className={styles.noSeImprime}>
            <Grupo>
              <FilaElegir
                nombre="Año"
                valor={anio}
                alCambiar={setAnio}
                opciones={anios.map((a) => [a, a])}
              />
            </Grupo>
          </div>
        )}
        {vista === 'mes' ? (
          <DelMes datos={datos} mes={mes} />
        ) : (
          <DelAnio datos={datos} anio={anio} />
        )}
      </div>
    </Pagina>
  )
}

function DelMes({ datos, mes }: { datos: Datos; mes: Mes }) {
  const r = resumenDelMes(datos, mes)
  const total = (lista: RenglonResumen[]) => <Monto centavos={sumar(lista, (x) => x.monto)} />
  return (
    <div className={libro.columnas}>
      <div className={libro.columna}>
        <Totales entro={r.entro} salio={r.salio} />
        <Grupo titulo="De dónde entró" total={<Monto centavos={r.entro} />}>
          {r.ingresos.length === 0 && <Renglon titulo="Nada" apagado />}
          <Lista renglones={r.ingresos} />
        </Grupo>
        {r.deben.length > 0 && (
          <Grupo titulo="Quedaron debiendo" total={total(r.deben)}>
            <Lista renglones={r.deben} />
          </Grupo>
        )}
      </div>
      <div className={libro.columna}>
        <Grupo titulo="En qué se fue">
          {r.gastos.length === 0 && <Renglon titulo="Nada" apagado />}
          {r.historial ? (
            <Lista renglones={r.gastos} />
          ) : (
            <Categorias
              lista={r.gastos}
              a={(nombre) => `/movimientos?categoria=${encodeURIComponent(nombre)}`}
            />
          )}
        </Grupo>
      </div>
    </div>
  )
}

const Totales = ({ entro, salio }: { entro: number; salio: number }) => (
  <Grupo>
    <Renglon titulo="Entró" cuanto={<Monto centavos={entro} />} />
    <Renglon
      titulo="Salió"
      cuanto={salio ? <Monto centavos={salio} signo="gasto" /> : <Monto centavos={0} />}
    />
    <Renglon
      forma="suma"
      titulo="Neto"
      cuanto={<Monto centavos={entro - salio} signo="siempre" />}
    />
  </Grupo>
)

/** Del historial se puede abrir cada total, para ver de qué sale. */
const Lista = ({ renglones }: { renglones: RenglonResumen[] }) =>
  renglones.map((r) =>
    r.detalle && r.detalle.length > 1 ? (
      <Plegado key={r.nombre} titulo={r.nombre} cuanto={<Monto centavos={r.monto} />}>
        {r.detalle.map((d, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: el historial no cambia.
          <Renglon key={i} forma="menor" titulo={d} />
        ))}
      </Plegado>
    ) : (
      <Renglon
        key={r.nombre}
        titulo={r.nombre}
        sub={r.detalle?.[0]}
        cuanto={<Monto centavos={r.monto} />}
      />
    ),
  )

function DelAnio({ datos, anio }: { datos: Datos; anio: string }) {
  const r = resumenDelAnio(datos, anio)
  return (
    <div className={libro.columnas}>
      <div className={libro.columna}>
        <Totales entro={r.entro} salio={r.salio} />
        <Grupo titulo="Mes a mes">
          <table className={`${libro.tabla} ${styles.meses}`}>
            <thead>
              <tr>
                <th scope="col">Mes</th>
                <th scope="col" className={libro.numero}>
                  Entró
                </th>
                <th scope="col" className={libro.numero}>
                  Salió
                </th>
                <th scope="col" className={libro.numero}>
                  Neto
                </th>
              </tr>
            </thead>
            <tbody>
              {r.meses.map((m) => (
                <tr key={m.mes}>
                  <td>
                    <span className={styles.largo}>{mayuscula(nombreCorto(m.mes))}</span>
                    <span className={styles.corto} aria-hidden="true">
                      {mayuscula(nombreCorto(m.mes).slice(0, 3))}
                    </span>
                  </td>
                  <td className={libro.numero}>
                    <Monto centavos={m.entro} />
                  </td>
                  <td className={libro.numero}>
                    <Monto centavos={m.salio} />
                  </td>
                  <td className={`${libro.numero} ${libro.fuerte}`}>
                    <Monto centavos={m.entro - m.salio} signo="siempre" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Grupo>
      </div>
      <div className={libro.columna}>
        <Grupo titulo="De dónde entró">
          <Categorias lista={r.ingresos} />
        </Grupo>
        <Grupo titulo="En qué se fue">
          <Categorias lista={r.gastos} />
        </Grupo>
      </div>
    </div>
  )
}
