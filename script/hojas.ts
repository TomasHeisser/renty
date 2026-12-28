import { aHojas, type HojaNueva } from '../src/dominio/hojas.ts'
import type { Datos } from '../src/dominio/tipos.ts'
import { COLECCIONES } from './base.ts'

export const HOJA_DATOS = '_datos'

/** Las hojas para mirar y, al final, los datos tal cual, para poder volver a cargarlos. */
export const hojasDelRespaldo = (datos: Datos): HojaNueva[] => [
  ...aHojas(datos),
  {
    nombre: HOJA_DATOS,
    oculta: true,
    formas: ['texto', 'texto', 'texto'],
    filas: [
      ['lista', 'id', 'dato'],
      ...COLECCIONES.flatMap((lista) =>
        (lista === 'config' ? [datos.config] : datos[lista]).map((dato) => [
          lista,
          dato.id,
          JSON.stringify(dato),
        ]),
      ),
    ],
  },
]

/** Al revés: lee la hoja de los datos tal cual. */
export function deHoja(filas: unknown[][]): { en: string; id: string; dato: object }[] {
  const [titulos, ...resto] = filas
  if (titulos?.join() !== 'lista,id,dato')
    throw new Error('Esa planilla no es un respaldo de Renty.')
  return resto.map(([en, id, dato]) => ({
    en: String(en),
    id: String(id),
    dato: JSON.parse(String(dato)),
  }))
}
