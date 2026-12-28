import {
  ALQUILER_PROPIO,
  CASA,
  type Categoria,
  type Datos,
  FAMILIA,
  GENERAL,
  LEGALES,
  llano,
} from './tipos.ts'

/** Para lo que nunca se cargó. */
const REGLAS: [RegExp, string][] = [
  [new RegExp(llano(ALQUILER_PROPIO)), ALQUILER_PROPIO],
  [/seguro/, 'Seguro'],
  [/nafta|patente|service|lavado|lavadero|\bauto\b|\bmoto\b|cubierta|combustible|ypf/, 'Auto'],
  [/abogad|carta documento|sucesion|escriban|papeles/, LEGALES],
  [/tasa/, 'Tasa urbana'],
  [/\bapi\b|impuesto/, 'API'],
  [/\babu(ela)?\b/, FAMILIA],
  [/luz.*(depto|departamento)|(depto|departamento).*luz/, 'Luz deptos'],
  [/\bluz\b|\bepe\b/, 'Luz'],
  [/\bgas\b|esperanza servicios/, 'Gas'],
  [/\bagua\b|\bassa\b/, 'Agua'],
  [/internet|wiltel|fibra/, 'Internet'],
  [
    /arreglo|plomer|gasista|electricista|albanil|pintur|ferreteria|cerrajer|yeso|zingueria|reparacion|materiales/,
    'Mantenimiento',
  ],
]

export const categoriasDe = (datos: Datos, tipo: Categoria['tipo']) =>
  datos.config.categorias.filter((c) => c.tipo === tipo && !c.archivada)

/** La categoría de un gasto, según gastos parecidos de antes o, si no hay, por sus palabras. */
export function sugerirCategoria(datos: Datos, texto: string): string | null {
  const palabras = llano(texto)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 3)
  if (!palabras.length) return null
  const validas = new Set(categoriasDe(datos, 'Gasto').map((c) => c.nombre))
  const puntos = new Map<string, number>()
  const contar = (concepto: string, categoria: string, peso: number) => {
    if (!validas.has(categoria)) return
    const otro = llano(concepto)
    const coinciden = palabras.filter((p) => otro.includes(p)).length
    if (coinciden) puntos.set(categoria, (puntos.get(categoria) ?? 0) + coinciden * peso)
  }
  for (const m of datos.movimientos) if (m.tipo === 'Gasto') contar(m.concepto, m.categoria, 2)
  for (const f of datos.historial.flatMap((h) => h.filas)) {
    if (f.tipo !== 'Gasto') continue
    for (const uno of f.detalle.split(' · ')) contar(uno, f.categoria, 1)
  }
  const mejor = [...puntos].sort((a, b) => b[1] - a[1])[0]
  if (mejor) return mejor[0]
  const t = llano(texto)
  return REGLAS.find(([regla, categoria]) => regla.test(t) && validas.has(categoria))?.[1] ?? null
}

/** A qué parte de la propiedad corresponde, según la categoría. */
export function sugerirUnidad(datos: Datos, categoria: string): string {
  const c = datos.config.categorias.find((x) => x.nombre === categoria)
  return c?.unidad ?? (c?.tipo === 'Ingreso' ? GENERAL : CASA)
}
