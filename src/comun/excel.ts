import type { Escrita, HojaNueva } from '../dominio/hojas.ts'
import { armarZip } from './zip.ts'

// Un .xlsx es un .zip con archivos XML. Escribirlo a mano son pocas líneas; las librerías pesan más que la app.
const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
const PRINCIPAL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const RELACIONES = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PAQUETE = 'http://schemas.openxmlformats.org/package/2006'
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'

/** El lugar de cada formato en `cellXfs`. */
const FORMATOS = { texto: 0, titulo: 1, fecha: 2, plata: 3, numero: 0 }
const ANCHOS = { fecha: 12, plata: 16, numero: 12 }
const estilos = `${XML}<styleSheet xmlns="${PRINCIPAL}"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;$&quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`

// Los caracteres de control no se pueden escribir en un XML, ni siquiera codificados.
const INVALIDOS = /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu
const xml = (texto: string) =>
  texto
    .replace(INVALIDOS, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

/** Excel cuenta los días desde el 30 de diciembre de 1899. */
const enDias = (d: Date) =>
  (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5

function celda(valor: Escrita, columna: number, fila: number, formato: number) {
  if (valor === '') return ''
  const lugar = `r="${String.fromCharCode(65 + columna)}${fila}" s="${formato}"`
  if (valor instanceof Date) return `<c ${lugar}><v>${enDias(valor)}</v></c>`
  if (typeof valor === 'number') return `<c ${lugar}><v>${valor}</v></c>`
  // Siempre como texto: aunque empiece con "=", nunca es una fórmula.
  return `<c ${lugar} t="inlineStr"><is><t xml:space="preserve">${xml(String(valor))}</t></is></c>`
}

function hoja({ formas, filas }: HojaNueva) {
  const anchos = formas.map((forma, i) => {
    if (forma !== 'texto') return ANCHOS[forma]
    return Math.min(45, Math.max(10, ...filas.map((fila) => String(fila[i]).length + 2)))
  })
  const columnas = anchos.map(
    (ancho, i) => `<col min="${i + 1}" max="${i + 1}" width="${ancho}" customWidth="1"/>`,
  )
  const renglones = filas.map((fila, f) => {
    const celdas = fila.map((valor, c) =>
      celda(valor, c, f + 1, f ? FORMATOS[formas[c] ?? 'texto'] : FORMATOS.titulo),
    )
    return `<row r="${f + 1}">${celdas.join('')}</row>`
  })
  // Los títulos quedan fijos al bajar.
  return `${XML}<worksheet xmlns="${PRINCIPAL}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columnas.join('')}</cols><sheetData>${renglones.join('')}</sheetData></worksheet>`
}

export function armarExcel(hojas: HojaNueva[]) {
  const cada = (escribir: (hoja: HojaNueva, n: number) => string) =>
    hojas.map((una, i) => escribir(una, i + 1)).join('')
  const relacion = (id: number, tipo: string, destino: string) =>
    `<Relationship Id="rId${id}" Type="${RELACIONES}/${tipo}" Target="${destino}"/>`
  const parte = (ruta: string, tipo: string) =>
    `<Override PartName="/xl/${ruta}.xml" ContentType="${TIPO}.${tipo}+xml"/>`
  return armarZip([
    [
      '[Content_Types].xml',
      `${XML}<Types xmlns="${PAQUETE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${parte('workbook', 'sheet.main')}${parte('styles', 'styles')}${cada((_, n) => parte(`worksheets/sheet${n}`, 'worksheet'))}</Types>`,
    ],
    [
      '_rels/.rels',
      `${XML}<Relationships xmlns="${PAQUETE}/relationships">${relacion(1, 'officeDocument', 'xl/workbook.xml')}</Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `${XML}<workbook xmlns="${PRINCIPAL}" xmlns:r="${RELACIONES}"><sheets>${cada(({ nombre }, n) => `<sheet name="${xml(nombre)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `${XML}<Relationships xmlns="${PAQUETE}/relationships">${cada((_, n) => relacion(n, 'worksheet', `worksheets/sheet${n}.xml`))}${relacion(hojas.length + 1, 'styles', 'styles.xml')}</Relationships>`,
    ],
    ['xl/styles.xml', estilos],
    ...hojas.map((una, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, hoja(una)]),
  ])
}

/** En el teléfono se elige dónde guardarlo o a quién mandarlo; en la computadora, se baja. */
export async function descargarExcel(hojas: HojaNueva[], nombre: string) {
  const archivo = new File([armarExcel(hojas)], nombre, { type: `${TIPO}.sheet` })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      // Si el navegador no lo permitió, se descarga.
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(archivo)
  link.download = nombre
  link.click()
  // Un rato después, porque la descarga empieza cuando el navegador puede.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
