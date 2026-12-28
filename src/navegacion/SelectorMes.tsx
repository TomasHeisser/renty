import { IconChevronDown, IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { useDatos } from '../almacen/contexto.tsx'
import { elegirMes, useHoy, useMes } from '../comun/dia.ts'
import {
  type Mes,
  mayuscula,
  mesDe,
  nombreCorto,
  nombreMes,
  sumarMeses,
} from '../dominio/fechas.ts'
import { mesesConDatos } from '../dominio/resumen.ts'
import styles from './SelectorMes.module.css'

/**
 * El mes como título: se toca para elegir otro, y con las flechas se va de a uno. Primero el de ahora,
 * después el que sigue, y abajo los anteriores.
 */
export function SelectorMes({
  mes,
  alElegir = elegirMes,
  conHistorial = false,
}: {
  mes: Mes
  alElegir?: (mes: Mes) => void
  /** También los meses de antes de la planilla nueva, que solo tienen totales. */
  conHistorial?: boolean
}) {
  const datos = useDatos()
  const actual = mesDe(useHoy())
  const siguiente = sumarMeses(actual, 1)
  const inicio = mesDe(datos.config.fechaInicial)
  const pasados = mesesConDatos(datos, actual).filter((m) => m !== actual && m < actual)
  const anteriores = pasados
    .filter((m) => conHistorial || m >= inicio)
    .sort((a, b) => (a < b ? 1 : -1))
  const ultimoFuturo = datos.movimientos.reduce(
    (u, m) => (m.periodo > u ? m.periodo : u),
    siguiente,
  )
  const futuros: Mes[] = []
  for (let m = sumarMeses(siguiente, 1); m <= ultimoFuturo; m = sumarMeses(m, 1)) futuros.push(m)

  const lista = [actual, siguiente, ...futuros, ...anteriores]
  if (!lista.includes(mes)) lista.push(mes)
  const primero = anteriores.at(-1) ?? actual
  const ultimo = futuros.at(-1) ?? siguiente

  return (
    <div className={styles.mes}>
      <label className={styles.titulo}>
        <span aria-hidden="true">
          {mayuscula(nombreCorto(mes))} <span className={styles.anio}>{mes.slice(0, 4)}</span>
        </span>
        <IconChevronDown aria-hidden="true" size={18} />
        <select aria-label="Mes" value={mes} onChange={(evento) => alElegir(evento.target.value)}>
          {lista.map((m) => (
            <option key={m} value={m}>
              {mayuscula(nombreMes(m))}
              {m === actual ? ' · este mes' : ''}
            </option>
          ))}
        </select>
      </label>
      <span className={styles.flechas}>
        <button
          type="button"
          className={styles.flecha}
          aria-label="Mes anterior"
          disabled={mes <= primero}
          onClick={() => alElegir(sumarMeses(mes, -1))}
        >
          <IconChevronLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.flecha}
          aria-label="Mes siguiente"
          disabled={mes >= ultimo}
          onClick={() => alElegir(sumarMeses(mes, 1))}
        >
          <IconChevronRight aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}

/** El que comparten Inicio, Movimientos y Boletas. */
export const MesElegido = () => <SelectorMes mes={useMes()} />
