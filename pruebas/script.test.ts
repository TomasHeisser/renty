import { describe, expect, it } from 'vitest'
import { aSimple, aValor } from '../script/base.ts'
import { deHoja, HOJA_DATOS, hojasDelRespaldo } from '../script/hojas.ts'
import { incorporar, leerPdf, type Origen, pedirPdf } from '../script/incorporar.ts'
import {
  cuotasDelMailEpe,
  cuotasSinPdf,
  type Leida,
  leerAssa,
  leerEpe,
  leerGas,
  leerInternet,
  nombreDelPdf,
  proveedorDelPdf,
} from '../script/leer.ts'
import { type Cuentas, clasificar, linkDeFactura, textoDeHtml } from '../script/mails.ts'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { tienePdf } from '../src/dominio/boletas.ts'
import type { Boleta } from '../src/dominio/tipos.ts'

// Los números y los montos son inventados, con la forma de las boletas reales. Lo que se lee de cada texto se
// comparó con el lector de la app anterior antes de dejar de usarla.

const sinNotas = <T extends { notas: string[] }>({ notas: _, ...queda }: T) => queda

const EPE = (extra = '') => `Número de Cliente: 001111111
Consumo Total: 1.234 kWh Evolución Período de Consumo Desde: 27/08/2026 Hasta: 26/10/2026 Días: 60 ${extra}
Fecha de Vencimiento Importe Total Cuota 1 09/12/2026 $*45.000,50 Fecha de Vencimiento Importe Total Cuota 2 08/01/2027 $*45.000,49
Vencimiento con Recargo Cuota 1 Fecha: 21/12/2026 Importe Total: $*45.200,60 Recargo por mora Vencimiento con Recargo Cuota 2 Fecha: 18/01/2027 Importe Total: $*45.200,59 Empresa Provincial de la Energía`
const BARRAS =
  ' Cuota 2 5 978 1 07 500000001 02 080127 000004500049 10 0020010 0 10 Cuota 1 4 978 1 07 500000001 01 091226 000004500050 12 0020010 0 12'
const ASSA = `2026/06 Punto Suministro: 00555555 NO MEDIDO VOL.FACTURADO 100,50m3
53-040-01-00000001-141226-00000010000010-15-0000300005-00-0000000000-5 53-040-01-00000001-140127-00000010000010-15-0000300005-00-0000000000-6
Importe Deuda 0,00 14/01/2027 $**100.000,10 PAGO AL 29/01/2027 $**103.000,15 14/12/2026 $**100.000,10 PAGO AL 29/12/2026 $**103.000,15`
const GAS = (
  montos: string,
  suelto: string,
  total = '68.205,80',
) => `Esperanza Servicios SAPEM NUMERO CLIENTE 7777 TOTAL A PAGAR $ ${total} VENCIMIENTO 10/12/2026
Cargo Fijo Cargo por M3 Consumo: 100,00 x 300,000000 I.B.Transporte I.B.Distrib (C.Fijo) I.B.Distrib (Valor Gas) Ley 25413 - Transporte Ley 25413 - Distribución IVA 21% Valor Gas Tasa Uso Espacio Público Fdo.Fiduciario Art.75 Ley 25565
LIQUIDACION 1 de 2 811 31/08/2026 52.006,00 R 31/10/2026 52.190,00 R 184,00 CONSUMO TOTAL 200,00 EVOLUCION DE SU CONSUMO 20.000,00 Período 200,00
${montos} DETALLE DE DEUDA PENDIENTE No registra deuda pendiente 20.000,000000 300,000000 ${suelto}`
const SUELTO = '30.000,00 100,00 780,00 1.200,00 500,00 400,00 2.600,00 1.500,00'
const CON_MORA = `NUMERO CLIENTE 7777 TOTAL A PAGAR $ 68.326,80 10/09/2026 Tipo Servicio: VENCIMIENTO DIRECCION LIQUIDACION 2 de 2
811 30/04/2026 50.779,00 R 30/06/2026 51.334,00 R 555,00 Cargo Fijo Cargo por M3 Consumo: 100,00 x 300,000000 I.B.Transporte I.B.Distrib (C.Fijo) I.B.Distrib (Valor Gas)
Ley 25413 - Transporte Ley 25413 - Distribución Interes por Mora-FB-2-1 IVA 21% Valor Gas IVA 21% Tasa Uso Espacio Público CONSUMO TOTAL 200,00
20.000,00 30.000,00 100,00 780,00 1.200,00 500,00 400,00 100,00 11.125,80 21,00 2.600,00 646,42 No registra deuda pendiente Tasa de interés por mora a la fecha de emisión:1,91%
Fdo.Fiduciario Art.75 Ley 25565 TOTAL A PAGAR 1.500,00 $ 68.326,80 20.000,000000 VENCIMIENTO 10/09/2026`
const PERSONAL =
  'JUAN PEREZ CALLE FALSA 123 TOTAL A PAGAR: $ 123.456,78 VENCIMIENTO: 06/01/2027 TELECOM ARGENTINA S.A. Fecha de Emisión : 21/12/2026 Periodo de Abono: 21/12 al 20/01'

describe('lee cada boleta', () => {
  it.each([
    ['EPE con barras', EPE() + BARRAS],
    ['EPE solo texto', EPE('EXISTIR DEUDA VENCIDA IMPAGA')],
    ['EPE recargo impreso', EPE().replace('45.200,59', '45.200,58') + BARRAS],
  ])('%s', (_, t) => {
    expect(leerEpe(t).cuotas.map(sinNotas)).toMatchSnapshot()
    expect(leerEpe(t).cuotas[0]?.monto1).toBe(4_500_050)
    expect(leerEpe(t).cuotas[1]?.vto1).toBe('2027-01-08')
  })
  it.each([
    ['con barras', ASSA],
    ['solo texto', ASSA.replace(/53-040\S+/g, '')],
  ])('ASSA %s', (_, t) => {
    expect(leerAssa(t).cuotas.map(sinNotas)).toMatchSnapshot()
    expect(leerAssa(t).cuotas[0]).toMatchObject({ desde: '2026-11-01', hasta: '2026-12-31' })
  })
  it.each([
    ['con un monto suelto', GAS(SUELTO, '688 11.125,80'), 2_638_000],
    ['con interés por mora', CON_MORA, 2_638_000],
    ['que no cierra', GAS(SUELTO, '688 11.125,80', '69.000,00'), 0],
  ])('gas %s', (_, t, fijo) => {
    expect(leerGas(t).cuotas.map(sinNotas)).toMatchSnapshot()
    expect(leerGas(t).cuotas[0]?.fijo).toBe(fijo)
  })
  it.each([
    PERSONAL,
    'Cuenta N° 0012345000 Total Facturado: $40123.45 VENCIMIENTO: 04/01/2027',
    'Total a pagar $150.123,40 Vencimiento 09/12/2026',
  ])('internet %#', (t) => {
    expect(leerInternet(t).cuotas.map(sinNotas)).toMatchSnapshot()
  })
  it('si falta un dato, no inventa', () => {
    expect(() => leerEpe('nada')).toThrow(/período/)
    expect(() => leerGas('nada')).toThrow(/total/)
    expect(() => leerAssa('2026/06')).toThrow(/vencimientos/)
    expect(proveedorDelPdf('Apunte de Análisis')).toBeNull()
  })
})

const cuentas: Cuentas = {
  epe: { '1111111': 'Depto 1' },
  gas: '7777',
  agua: 'Ref. 1 / P.S. 00555555',
  internet: '0012345000',
}
const datos = ejemplo('2026-12-20')
const base = { ...datos, boletas: [] as Boleta[] }
const origen: Origen = { grupo: 'mail:abc', recibida: '2026-12-18', link: 'https://drive/pdf' }
const leer = (proveedor: Leida['proveedor'], texto: string) => {
  const r = leerPdf(proveedor, texto, cuentas)
  if (typeof r === 'string') throw new Error(r)
  return r
}

describe('qué hace con cada boleta', () => {
  it('reconoce lo que es de la casa', () => {
    expect(leerPdf('EPE', EPE().replace('001111111', '009999999'), cuentas)).toMatch(/otro cliente/)
    expect(leerPdf('ASSA', ASSA.replace('00555555', '00999999'), cuentas)).toMatch(/otro punto/)
    expect(leerPdf('Personal', PERSONAL.replace('FALSA', 'OTRA'), cuentas)).toMatch(/otra cuenta/)
    const mail = (asunto: string, texto = '') => ({ asunto, texto })
    expect(clasificar('ASSA', mail('ASSA Plan de Facilidades de Pago'), cuentas).boleta).toBe(false)
    expect(clasificar('EPE', mail('NRO. CLIENTE: 1111111, Dom'), cuentas)).toMatchObject({
      cliente: '1111111',
    })
    expect(
      clasificar('Wiltel', mail('FACTURA Wiltel SA', 'Cuenta N° 0099999000'), cuentas).boleta,
    ).toBe(false)
  })
  it('las cuotas quedan juntas por revisar, y el mismo mail no las repite', () => {
    const r = incorporar(base, leer('EPE', EPE() + BARRAS), origen)
    expect(r.guardar.map((b) => [b.id, b.grupo, b.estado, b.medidorDe])).toEqual([
      ['mail-abc-1', 'mail:abc', 'porRevisar', 'Depto 1'],
      ['mail-abc-2', 'mail:abc', 'porRevisar', 'Depto 1'],
    ])
    const otra = incorporar({ ...base, boletas: r.guardar }, leer('EPE', EPE()), {
      ...origen,
      grupo: 'pdf:x',
    })
    expect([otra.nuevas, otra.yaEstaban, otra.guardar.length]).toEqual([0, 2, 0])
    const descartadas = r.guardar.map((b) => ({ ...b, estado: 'descartada' as const }))
    expect(incorporar({ ...base, boletas: descartadas }, leer('EPE', EPE()), origen).nuevas).toBe(0)
  })
  it('lo de antes de Renty no se carga', () => {
    const r = incorporar(base, leer('Esperanza Servicios', CON_MORA), origen)
    expect([r.viejas, r.nuevas]).toEqual([1, 0])
  })
  it('el PDF completa la que se armó con el mail, y no toca lo cobrado si cambia el redondeo', () => {
    const mail = cuotasDelMailEpe('09-12-2026 $ 45.000,00 08-01-2027 $ 45.000,00')
    const d = { cuotas: mail, desde: '2026-08-27', contratos: [], redondeo: 100_000 }
    expect(cuotasSinPdf(d)).toMatch(/redondeo/)
    const justas = mail.map((c) => ({ ...c, monto1: 4_550_000 }))
    const cuotas = cuotasSinPdf({ ...d, cuotas: justas })
    if (typeof cuotas === 'string') throw new Error(cuotas)
    expect(cuotas[0]).toMatchObject({ monto2: 4_573_100, sinPdf: true, periodoEstimado: true })
    const leida: Leida = { proveedor: 'EPE', servicio: 'Luz', medidorDe: 'Depto 1', cuotas }
    const cargadas = incorporar(base, leida, origen).guardar.map((b) => ({
      ...b,
      estado: 'cargada' as const,
    }))
    expect(cargadas.some(tienePdf)).toBe(false)
    const pdf = leer(
      'EPE',
      EPE()
        .replace(/45\.000,(50|49)/g, '45.500,$1')
        .replace(/45\.200,(60|59)/g, '45.731,$1'),
    )
    const r = incorporar({ ...base, boletas: cargadas }, pdf, { ...origen, grupo: 'pdf:y' })
    expect([r.completadas, r.nuevas]).toEqual([2, 0])
    expect(r.guardar[0]).toMatchObject({ monto1: 4_550_050, estado: 'cargada', id: 'mail-abc-1' })
    expect(r.guardar.every(tienePdf)).toBe(true)
    const justo = cargadas.map((b) => ({ ...b, monto1: 4_550_000, monto2: 4_600_000 }))
    const otro = incorporar(
      { ...base, boletas: justo },
      leer(
        'EPE',
        EPE()
          .replace(/45\.000,(50|49)/g, '45.500,$1')
          .replace(/45\.200,(60|59)/g, '46.000,$1'),
      ),
      origen,
    )
    expect(otro.guardar[0]).toMatchObject({ monto1: 4_550_000, monto2: 4_600_000 })
    expect(otro.guardar[0]?.notas).toMatch(/cambia el redondeo/)
  })
  it('la que pedía el PDF lo recibe en su lugar', () => {
    const espera = pedirPdf(
      { proveedor: 'EPE', servicio: 'Luz', medidorDe: 'Depto 1' },
      origen,
      'falta un dato',
      cuotasDelMailEpe('09-12-2026 $ 45.000,00 08-01-2027 $ 45.000,00'),
    )
    const r = incorporar({ ...base, boletas: espera }, leer('EPE', EPE()), {
      ...origen,
      grupo: 'pdf:z',
    })
    expect(r.guardar.map((b) => [b.id, b.grupo, tienePdf(b)])).toEqual([
      ['mail-abc-1', 'mail:abc', true],
      ['mail-abc-2', 'mail:abc', true],
    ])
    const sinDatos = pedirPdf(
      { proveedor: 'EPE', servicio: 'Luz', medidorDe: 'Depto 1' },
      origen,
      'no se pudo leer',
    )
    const uno = incorporar({ ...base, boletas: sinDatos }, leer('EPE', EPE()), origen)
    expect(uno.guardar.map((b) => b.id)).toEqual(['mail-abc-1', 'mail-abc-2'])
  })
  it('si llega otra con otro monto avisa, y lo descartado no vuelve por otro mail', () => {
    const leida = leer('ASSA', ASSA)
    if (!leida) throw new Error()
    const boletas = incorporar(base, leida, origen).guardar
    const cara = { ...leida, cuotas: leida.cuotas.map((c) => ({ ...c, monto1: c.monto1 + 9e6 })) }
    const otro = { ...origen, grupo: 'mail:otro' }
    const r = incorporar({ ...base, boletas }, cara, otro)
    expect(r.nuevas).toBe(0)
    expect(r.guardar[0]?.notas).toContain('OJO: llegó otra del mismo vencimiento')
    expect(incorporar({ ...base, boletas: r.guardar }, cara, otro).guardar).toHaveLength(0)
    const descartadas = boletas.map((b) => ({ ...b, estado: 'descartada' as const }))
    expect(incorporar({ ...base, boletas: descartadas }, leida, otro).guardar).toHaveLength(0)
    const suelto = { ...origen, grupo: 'pdf:1' }
    expect(incorporar({ ...base, boletas: descartadas }, leida, suelto).nuevas).toBeGreaterThan(0)
  })

  it('el archivo se llama por el mes en que vence', () => {
    expect(nombreDelPdf(leer('EPE', EPE()))).toBe('2026-12 Luz Depto 1 (cons. 27-08 a 26-10).pdf')
    expect(nombreDelPdf(leer('ASSA', ASSA))).toBe('2026-12 Agua Casa (bim. 06 nov-dic).pdf')
    expect(nombreDelPdf(leer('Personal', PERSONAL))).toBe(
      '2027-01 Internet Casa (abono 21-12 a 20-01).pdf',
    )
  })
  it('solo sigue links al sitio del proveedor', () => {
    const a = (url: string) => `<a href="${url}"><b>Ver&nbsp;Factura</b></a>`
    expect(linkDeFactura('ASSA', a('https://assa.facturadospuntocero.com/x?a=1&amp;b=2'))).toBe(
      'https://assa.facturadospuntocero.com/x?a=1&b=2',
    )
    expect(linkDeFactura('ASSA', a('https://assa.facturadospuntocero.com.malo.com/x'))).toBe('')
    for (const trampa of [
      'https://assa.facturadospuntocero.com:443@malo.com/x',
      'https://assa.facturadospuntocero.com@malo.com/x',
      'https://assa.facturadospuntocero.com\\@malo.com/x',
      'https://malo.com\\assa.facturadospuntocero.com/x',
    ]) {
      expect(linkDeFactura('ASSA', a(trampa))).toBe('')
    }
    expect(textoDeHtml('<style>a{}</style>per&iacute;odo &amp; m&aacute;s')).toBe('período & más')
    expect(textoDeHtml('a &#99999999; b &#55296; c &#241;')).toBe('a b c ñ')
  })
})

describe('respaldo', () => {
  it('se puede volver a cargar tal cual', () => {
    const hojas = hojasDelRespaldo(datos)
    for (const h of hojas) {
      expect(h.filas.every((fila) => fila.length === h.formas.length)).toBe(true)
    }
    const vuelta = deHoja(hojas.find((h) => h.nombre === HOJA_DATOS)?.filas ?? [])
    const movimientos = vuelta.filter((d) => d.en === 'movimientos').map((d) => d.dato)
    expect(movimientos).toEqual(JSON.parse(JSON.stringify(datos.movimientos)))
    expect(vuelta.some((d) => d.en === 'config' && d.id === 'general')).toBe(true)
  })
  it('un dato va a la base y vuelve igual', () => {
    for (const m of [...datos.movimientos, ...datos.reglas, datos.config]) {
      expect(aSimple(aValor(m))).toEqual(JSON.parse(JSON.stringify(m)))
    }
  })
})
