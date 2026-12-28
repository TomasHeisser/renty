import { mesDeCaja } from '../src/dominio/cuentas.ts'
import { nombreMes } from '../src/dominio/fechas.ts'
import { PESO } from '../src/dominio/plata.ts'
import type { Datos, Movimiento } from '../src/dominio/tipos.ts'
import { COLECCIONES } from './base.ts'

/*
 * El respaldo, como hojas de una planilla: una por lista para mirar, y al final los datos tal cual, para
 * poder volver a cargarlos.
 */

export type Escrita = string | number | boolean | Date
type Forma = 'texto' | 'plata' | 'fecha' | 'numero'
export type HojaNueva = { nombre: string; formas: Forma[]; filas: Escrita[][]; oculta?: boolean }

export const HOJA_DATOS = '_datos'

const fecha = (texto: string | undefined): Escrita => {
  if (!texto) return ''
  const [a = 0, m = 1, d = 1] = texto.split('-').map(Number)
  return new Date(a, m - 1, d)
}
const enPesos = (centavos: number | undefined): Escrita =>
  centavos === undefined ? '' : centavos / PESO
/** Un texto que empieza así, Sheets lo toma como una fórmula. */
const texto = (t: string) => (/^[=+@'-]/.test(t) ? `'${t}` : t)

type Columna<T> = [titulo: string, forma: Forma, valor: (uno: T) => Escrita | undefined]

function hoja<T>(nombre: string, lista: T[], columnas: Columna<T>[]): HojaNueva {
  return {
    nombre,
    formas: columnas.map(([, forma]) => forma),
    filas: [
      columnas.map(([titulo]) => titulo),
      ...lista.map((uno) =>
        columnas.map(([, , valor]) => {
          const v = valor(uno) ?? ''
          return typeof v === 'string' ? texto(v) : v
        }),
      ),
    ],
  }
}

const porFecha = (a: Movimiento, b: Movimiento) =>
  a.fecha.localeCompare(b.fecha) || a.orden - b.orden

export function aHojas(datos: Datos): HojaNueva[] {
  const inquilino = new Map(datos.contratos.map((c) => [c.id, c]))
  const desde = <T extends { desde: string }>(lista: T[]) =>
    [...lista].sort((a, b) => a.desde.localeCompare(b.desde))
  return [
    hoja('Movimientos', [...datos.movimientos].sort(porFecha), [
      ['Fecha', 'fecha', (m) => fecha(m.fecha)],
      ['Período', 'texto', (m) => nombreMes(m.periodo)],
      ['Unidad', 'texto', (m) => m.unidad],
      ['Persona', 'texto', (m) => m.persona],
      ['Categoría', 'texto', (m) => m.categoria],
      ['Concepto', 'texto', (m) => m.concepto],
      ['Tipo', 'texto', (m) => m.tipo],
      ['Monto', 'plata', (m) => enPesos(m.monto)],
      ['Estado', 'texto', (m) => m.estado],
      ['Cuenta', 'texto', (m) => m.cuenta],
      ['Notas', 'texto', (m) => m.notas],
    ]),
    hoja(
      'Boletas',
      [...datos.boletas].sort((a, b) => a.vto1.localeCompare(b.vto1)),
      [
        ['Servicio', 'texto', (b) => b.servicio],
        ['Medidor de', 'texto', (b) => b.medidorDe],
        ['Cuota', 'texto', (b) => b.cuota],
        ['Consumo desde', 'fecha', (b) => fecha(b.desde)],
        ['Consumo hasta', 'fecha', (b) => fecha(b.hasta)],
        ['Consumo', 'numero', (b) => b.consumo ?? ''],
        ['Vence', 'fecha', (b) => fecha(b.vto1)],
        ['Monto', 'plata', (b) => enPesos(b.monto1)],
        ['2do vencimiento', 'fecha', (b) => fecha(b.vto2)],
        ['Monto 2do', 'plata', (b) => (b.monto2 ? enPesos(b.monto2) : '')],
        ['Cargo fijo', 'plata', (b) => (b.fijo ? enPesos(b.fijo) : '')],
        ['Gasto registrado', 'plata', (b) => enPesos(b.reparto?.gasto)],
        ['Depto 1', 'plata', (b) => enPesos(b.reparto?.cobrar['Depto 1'])],
        ['Depto 2', 'plata', (b) => enPesos(b.reparto?.cobrar['Depto 2'])],
        ['Depto 3', 'plata', (b) => enPesos(b.reparto?.cobrar['Depto 3'])],
        ['Paga la casa', 'plata', (b) => enPesos(b.reparto?.casa)],
        ['Estado', 'texto', (b) => b.estado],
        ['Link', 'texto', (b) => b.link],
        ['Notas', 'texto', (b) => b.notas],
      ],
    ),
    hoja(
      'Contratos',
      [...datos.contratos].sort((a, b) => a.orden - b.orden),
      [
        ['Unidad', 'texto', (c) => c.unidad],
        ['Inquilino', 'texto', (c) => c.inquilino],
        ['Gestiona', 'texto', (c) => c.gestiona],
        ['Entrada', 'fecha', (c) => fecha(c.entrada)],
        ['Salida', 'fecha', (c) => fecha(c.salida)],
        ['Índice', 'texto', (c) => c.indice],
        ['Teléfono', 'texto', (c) => c.telefono],
      ],
    ),
    hoja('Alquileres', desde(datos.alquileres), [
      ['Unidad', 'texto', (a) => inquilino.get(a.contrato)?.unidad],
      ['Inquilino', 'texto', (a) => inquilino.get(a.contrato)?.inquilino],
      ['Desde', 'fecha', (a) => fecha(a.desde)],
      ['Monto', 'plata', (a) => enPesos(a.monto)],
    ]),
    hoja('Ocupación', desde(datos.ocupacion), [
      ['Desde', 'fecha', (o) => fecha(o.desde)],
      ['Unidad', 'texto', (o) => o.unidad],
      ['Personas', 'numero', (o) => o.personas],
      ['Calefactor', 'texto', (o) => (o.calefactor ? 'Sí' : 'No')],
      ['Notas', 'texto', (o) => o.notas],
    ]),
    hoja('Reparto', desde(datos.reglas), [
      ['Desde', 'fecha', (r) => fecha(r.desde)],
      ['Servicio', 'texto', (r) => r.servicio],
      ['Unidad', 'texto', (r) => r.unidad],
      ['Concepto', 'texto', (r) => r.concepto],
      ['Valor', 'numero', (r) => r.valor],
    ]),
    hoja(
      'Cierres',
      [...datos.cierres]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((c) => ({ c, caja: mesDeCaja(datos, c.id) })),
      [
        ['Mes', 'texto', ({ c }) => nombreMes(c.id)],
        ['Debería haber en el banco', 'plata', ({ caja }) => enPesos(caja.esperado.banco)],
        ['Debería haber en efectivo', 'plata', ({ caja }) => enPesos(caja.esperado.efectivo)],
        ['Banco al cerrar', 'plata', ({ c }) => enPesos(c.real?.banco)],
        ['Efectivo al cerrar', 'plata', ({ c }) => enPesos(c.real?.efectivo)],
        ['Cerrado el', 'fecha', ({ c }) => fecha(c.cerradoEl)],
        ['Último control', 'fecha', ({ c }) => fecha(c.control?.fecha)],
        ['Banco en el control', 'plata', ({ c }) => enPesos(c.control?.banco)],
        ['Efectivo en el control', 'plata', ({ c }) => enPesos(c.control?.efectivo)],
      ],
    ),
    hoja(
      'Ajustes',
      [...datos.ajustes].sort((a, b) => a.fecha.localeCompare(b.fecha)),
      [
        ['Fecha', 'fecha', (a) => fecha(a.fecha)],
        ['Monto', 'plata', (a) => enPesos(a.monto)],
        ['Cuenta', 'texto', (a) => a.cuenta],
        ['Nota', 'texto', (a) => a.nota],
      ],
    ),
    hoja('Seguros', datos.seguros, [
      ['Qué', 'texto', (s) => s.concepto],
      ['Compañía', 'texto', (s) => s.proveedor],
      ['Desde', 'fecha', (s) => fecha(s.desde)],
      ['Hasta', 'fecha', (s) => fecha(s.hasta)],
      ['Monto', 'plata', (s) => enPesos(s.monto)],
      ['Notas', 'texto', (s) => s.notas],
    ]),
    hoja(
      'Historial 2026',
      [...datos.historial]
        .sort((a, b) => a.id.localeCompare(b.id))
        .flatMap((mes) => mes.filas.map((f) => ({ ...f, mes: mes.id }))),
      [
        ['Mes', 'texto', (f) => nombreMes(f.mes)],
        ['Tipo', 'texto', (f) => f.tipo],
        ['Categoría', 'texto', (f) => f.categoria],
        ['Monto', 'plata', (f) => enPesos(f.monto)],
        ['Detalle', 'texto', (f) => f.detalle],
      ],
    ),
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
}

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
