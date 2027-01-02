import { beforeEach, describe, expect, it, vi } from 'vitest'

// Las carpetas se leen al cargar el script: tienen que estar antes.
vi.hoisted(() => vi.stubEnv('VITE_CARPETAS', '{"Casa":"casa","Depto 1":"uno"}'))

import { abrirMesa, cargarPdf, revisarMail } from '../script/revisar.ts'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import type { Boleta } from '../src/dominio/tipos.ts'
import { blob, googleDeMentira } from './google.ts'

const sinId = ({ id: _, ...dato }: Boleta) => dato

/** Una de agua de una sola cuota, con la forma de las reales. */
const agua = (bimestre: string, vto: string, monto: string) =>
  `${bimestre} Punto Suministro: 00111111 NO MEDIDO VOL.FACTURADO 100,50m3
Importe Deuda 0,00 ${vto} $**${monto} PAGO AL 29${vto.slice(2)} $**${monto}`
const SITIO = 'https://assa.facturadospuntocero.com/'
const LINK = (id: string) => `${SITIO}${id}`

let g: ReturnType<typeof googleDeMentira>
beforeEach(() => {
  g = googleDeMentira()
})
const llega = (id: string, texto: string) => {
  g.textos[`%PDF ${LINK(id)}`] = texto
  g.mails.push({
    id,
    de: 'facturadigital@aguassantafesinas.com',
    asunto: 'Factura digital',
    html: `<a href="${LINK(id)}">Ver factura</a>`,
  })
}
const boletas = () => g.lista<Boleta>('boletas')
const aceptarTodas = () => {
  for (const b of boletas().filter((x) => x.vto1)) {
    g.poner(`boletas/${b.id}`, { ...sinId(b), estado: 'cargada', v: (b.v ?? 0) + 1 })
  }
}
const resumen = () => boletas().map((b) => [b.id, b.estado, b.vto1, b.monto1])

describe('ninguna boleta ocupa el lugar de otra', () => {
  it('la de un mail no usa el lugar de otro que todavía no se pudo leer', () => {
    llega('A', agua('2026/05', '14/12/2026', '100.000,10'))
    llega('B', agua('2026/06', '14/02/2027', '200.000,20'))
    g.caidos.add(LINK('A'))
    revisarMail(false)
    aceptarTodas()
    g.caidos.clear()
    revisarMail(false)
    expect(resumen()).toEqual([
      ['mail-A-1', 'porRevisar', '2026-12-14', 10_000_010],
      ['mail-B-1', 'cargada', '2027-02-14', 20_000_020],
    ])
  })

  it('una corregida que se sube a mano no pisa la aceptada ni su PDF', () => {
    g.textos['%PDF uno'] = agua('2026/06', '14/02/2027', '200.000,20')
    g.textos['%PDF dos'] = agua('2026/06', '14/02/2027', '150.000,20')
    cargarPdf(blob('%PDF uno'), abrirMesa())
    aceptarTodas()
    expect(cargarPdf(blob('%PDF dos'), abrirMesa())).toContain('quedó por revisar')
    expect(resumen().map(([, ...resto]) => resto)).toEqual([
      ['cargada', '2027-02-14', 20_000_020],
      ['porRevisar', '2027-02-14', 15_000_020],
    ])
    expect(boletas()[1]?.notas).toContain('OJO: ya hay otra cargada de ese mes')
    expect(new Set(boletas().map((b) => b.link)).size).toBe(2)
    expect(g.archivos.map((a) => [a.nombre, a.contenido])).toEqual([
      ['2027-02 Agua Casa (bim. 06 nov-dic).pdf', '%PDF uno'],
      ['2027-02 Agua Casa (bim. 06 nov-dic) (2).pdf', '%PDF dos'],
    ])
  })

  it('el mismo PDF se guarda una sola vez', () => {
    g.textos['%PDF uno'] = agua('2026/06', '14/02/2027', '200.000,20')
    cargarPdf(blob('%PDF uno'), abrirMesa())
    expect(cargarPdf(blob('%PDF uno'), abrirMesa())).toContain('ya estaba cargada')
    expect(g.archivos).toHaveLength(1)
  })

  it('si llega otra con otro monto lo avisa, y ese mail no se ofrece para borrar', () => {
    llega('A', agua('2026/06', '14/02/2027', '200.000,20'))
    llega('B', agua('2026/06', '14/02/2027', '150.000,20'))
    revisarMail(false)
    expect(resumen()).toEqual([['mail-A-1', 'porRevisar', '2027-02-14', 20_000_020]])
    expect(boletas()[0]?.notas).toContain('OJO: llegó otra del mismo vencimiento por $150.000,20')
    expect([...g.etiquetados]).toEqual(['A'])
    expect(g.archivos).toHaveLength(2)
    // No se vuelve a bajar en cada pasada.
    g.caidos.add(LINK('B'))
    expect(revisarMail(false)).not.toContain('no se pudo leer')
  })

  it('no pisa una que se aceptó mientras el script trabajaba', () => {
    const molde = ejemplo('2026-12-20').boletas.find((b) => b.estado === 'porRevisar')
    for (const id of ['x', 'y']) g.poner(`boletas/${id}`, { ...sinId(molde as Boleta), v: 1 })
    const mesa = abrirMesa()
    const [x, y] = ['x', 'y'].map((id) => mesa.boletas.find((b) => b.id === id) as Boleta)
    g.poner('boletas/x', { ...sinId(molde as Boleta), estado: 'cargada', v: 2 })
    mesa.poner([y as Boleta])
    expect(() => mesa.poner([{ ...(x as Boleta), notas: 'otra' }])).toThrow('FAILED_PRECONDITION')
    expect(boletas().find((b) => b.id === 'x')?.estado).toBe('cargada')
  })

  it('un mail que falla no frena a los demás', () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {})
    llega('A', agua('2026/05', '14/12/2026', '100.000,10'))
    llega('B', agua('2026/06', '14/02/2027', '200.000,20'))
    Object.defineProperty(g.mails[0], 'html', {
      get: () => {
        throw new Error('roto')
      },
    })
    expect(revisarMail(false)).toMatch(/^1\sboleta nueva por revisar, 1\sno se pudo leer/)
    expect(resumen()).toEqual([['mail-B-1', 'porRevisar', '2027-02-14', 20_000_020]])
    expect([...g.etiquetados]).toEqual(['B'])
    expect(registro).toHaveBeenCalledOnce()
    registro.mockRestore()
  })
})
