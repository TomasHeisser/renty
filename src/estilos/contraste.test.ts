import { describe, expect, it } from 'vitest'
import css from './tokens.css?raw'

type Modo = 'claro' | 'oscuro'

/** El color en el teléfono y, si en la computadora es otro, también ese. */
function colores(nombre: string, modo: Modo): string[] {
  const antes = css.slice(0, css.indexOf('prefers-contrast'))
  const busca = new RegExp(`--color-${nombre}: light-dark\\((#\\w{6,8}), (#\\w{6,8})\\)`, 'g')
  const todos = [...antes.matchAll(busca)].map((m) => m[modo === 'claro' ? 1 : 2] ?? '')
  if (!todos.length) throw new Error(`Falta el color ${nombre} en tokens.css`)
  return todos
}

/** Luminancia relativa según WCAG 2.2. */
function luminancia(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const canal = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contraste(a: string, b: string): number {
  const [menos = 0, mas = 0] = [luminancia(a), luminancia(b)].sort((x, y) => x - y)
  return (mas + 0.05) / (menos + 0.05)
}

/** Un color con transparencia sobre otro. */
function sobre(vidrio: string, detras: string): string {
  const alfa = Number.parseInt(vidrio.slice(7), 16) / 255
  const canal = (i: number) => {
    const [arriba = 0, abajo = 0] = [vidrio, detras].map((c) =>
      Number.parseInt(c.slice(i, i + 2), 16),
    )
    return Math.round(arriba * alfa + abajo * (1 - alfa))
      .toString(16)
      .padStart(2, '0')
  }
  return `#${canal(1)}${canal(3)}${canal(5)}`
}

const PARES: [texto: string, fondos: string[]][] = [
  ['text', ['bg', 'surface', 'pressed', 'neutral', 'neutral-pressed', 'track', 'chosen']],
  ['text-muted', ['bg', 'bg-mid', 'bg-end', 'surface', 'pressed', 'neutral', 'track']],
  ['accent', ['bg', 'bg-end', 'surface', 'pressed', 'accent-soft', 'neutral']],
  ['positive', ['bg', 'surface', 'pressed']],
  ['danger', ['bg', 'bg-end', 'surface', 'pressed', 'neutral', 'danger-soft']],
  ['warning', ['bg', 'surface', 'pressed', 'warning-soft']],
  ['on-accent', ['accent-fill', 'accent-fill-pressed']],
  ['on-create', ['create', 'create-pressed']],
]

describe.each<Modo>(['claro', 'oscuro'])('contraste en modo %s', (modo) => {
  const minimo = (texto: string, fondo: string) =>
    Math.min(
      ...colores(texto, modo).flatMap((t) => colores(fondo, modo).map((f) => contraste(t, f))),
    )
  it.each(PARES.flatMap(([texto, fondos]) => fondos.map((fondo) => [texto, fondo])))(
    '%s sobre %s se lee (4,5:1)',
    (texto = '', fondo = '') => {
      expect(minimo(texto, fondo)).toBeGreaterThanOrEqual(4.5)
    },
  )
  // El peor caso: un bloque entero de ese color justo detrás de la barra.
  it.each(['bg', 'text', 'accent-fill', 'danger'])('la barra se lee con %s detrás', (detras) => {
    const [vidrio = '', atras = '', texto = ''] = ['glass', detras, 'text'].map(
      (c) => colores(c, modo)[0],
    )
    expect(contraste(texto, sobre(vidrio, atras))).toBeGreaterThanOrEqual(4.5)
  })
  it.each(['bg', 'surface'])('los bordes y las líneas se ven sobre %s (3:1)', (fondo) => {
    for (const color of ['field-border', 'line-2', 'line-3', 'accent']) {
      expect(minimo(color, fondo)).toBeGreaterThanOrEqual(3)
    }
  })
})
