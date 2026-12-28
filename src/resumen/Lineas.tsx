import { type PointerEvent, useState } from 'react'
import { plataEntera } from '../dominio/plata.ts'
import styles from './Lineas.module.css'

type Punto = { etiqueta: string; valores: (number | null)[] }

const ANCHO = 360
const ALTO = 150
const M = { arriba: 12, abajo: 24, izq: 8, der: 8 }

/** Dos líneas en el tiempo. Al pasar por encima, o tocarla, se lee ese punto arriba. */
export function Lineas({ puntos, series }: { puntos: Punto[]; series: string[] }) {
  const ultimo = puntos.length - 1
  const [elegido, setElegido] = useState<number>()
  const cual = elegido !== undefined && elegido <= ultimo ? elegido : ultimo
  const valores = puntos.flatMap((p) => p.valores.filter((v) => v !== null))
  // No arranca en cero: lo que importa es cuánto se separan.
  const min = Math.min(...valores) * 0.92
  const max = Math.max(...valores) * 1.04
  const x = (i: number) =>
    M.izq + (ultimo ? (i / ultimo) * (ANCHO - M.izq - M.der) : (ANCHO - M.izq - M.der) / 2)
  const y = (v: number) =>
    M.arriba + (1 - (v - min) / (max - min || 1)) * (ALTO - M.arriba - M.abajo)

  function mover(evento: PointerEvent<SVGSVGElement>) {
    const caja = evento.currentTarget.getBoundingClientRect()
    const lugar = ((evento.clientX - caja.left) / caja.width) * ANCHO
    const i = Math.round(((lugar - M.izq) / (ANCHO - M.izq - M.der)) * ultimo)
    setElegido(Math.max(0, Math.min(ultimo, i)))
  }

  const punto = puntos[cual]
  return (
    <figure className={styles.figura}>
      <figcaption className={styles.leyenda}>
        <span className={styles.fecha}>{punto?.etiqueta}</span>
        {series.map((nombre, s) => {
          const v = punto?.valores[s]
          return (
            <span key={nombre} className={styles.serie} data-serie={s}>
              {nombre} <b>{v === null || v === undefined ? '—' : plataEntera(v)}</b>
            </span>
          )
        })}
      </figcaption>
      <svg
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        className={styles.grafico}
        aria-hidden="true"
        onPointerMove={mover}
        onPointerDown={mover}
        onPointerLeave={() => setElegido(undefined)}
      >
        <line
          className={styles.eje}
          x1={M.izq}
          x2={ANCHO - M.der}
          y1={ALTO - M.abajo}
          y2={ALTO - M.abajo}
        />
        <line className={styles.cruz} x1={x(cual)} x2={x(cual)} y1={M.arriba} y2={ALTO - M.abajo} />
        {series.map((nombre, s) => (
          <g key={nombre} data-serie={s}>
            <polyline
              className={styles.linea}
              points={puntos
                .flatMap((p, i) => {
                  const v = p.valores[s]
                  return v === null || v === undefined ? [] : [`${x(i)},${y(v)}`]
                })
                .join(' ')}
            />
            {puntos.map((p, i) => {
              const v = p.valores[s]
              return v === null || v === undefined ? null : (
                <circle
                  key={p.etiqueta}
                  className={styles.punto}
                  cx={x(i)}
                  cy={y(v)}
                  r={i === cual ? 5 : 3.5}
                />
              )
            })}
          </g>
        ))}
        <text className={styles.texto} x={M.izq} y={ALTO - 6}>
          {puntos[0]?.etiqueta}
        </text>
        <text className={styles.texto} x={ANCHO - M.der} y={ALTO - 6} textAnchor="end">
          {puntos[ultimo]?.etiqueta}
        </text>
      </svg>
    </figure>
  )
}
