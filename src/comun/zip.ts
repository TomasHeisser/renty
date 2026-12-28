const TABLA = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
  return c
})

/** La suma de control que exige el formato. */
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (crc >>> 8) ^ (TABLA[(crc ^ byte) & 0xff] ?? 0)
  return (crc ^ 0xffffffff) >>> 0
}

/** Números de 2 o 4 bytes, del menos al más significativo. */
function empaquetar(...campos: [tamano: 2 | 4, valor: number][]) {
  const bytes = new Uint8Array(campos.reduce((t, [tamano]) => t + tamano, 0))
  const vista = new DataView(bytes.buffer)
  let en = 0
  for (const [tamano, valor] of campos) {
    if (tamano === 2) vista.setUint16(en, valor, true)
    else vista.setUint32(en, valor, true)
    en += tamano
  }
  return bytes
}

const VERSION = 20
const UTF8 = 0x0800
const SIN_COMPRIMIR = 0
// El 1 de enero de 1980: la hora no importa, y así los mismos datos dan el mismo archivo.
const FECHA = 0x21

/** Junta varios textos en un .zip. Sin comprimir: con estos tamaños no hace falta. */
export function armarZip(archivos: [nombre: string, contenido: string][]) {
  const codificar = new TextEncoder()
  const partes: Uint8Array[] = []
  const indice: Uint8Array[] = []
  let desde = 0
  for (const [nombre, contenido] of archivos) {
    const ruta = codificar.encode(nombre)
    const datos = codificar.encode(contenido)
    const comun: [2 | 4, number][] = [
      [2, VERSION],
      [2, UTF8],
      [2, SIN_COMPRIMIR],
      [2, 0],
      [2, FECHA],
      [4, crc32(datos)],
      [4, datos.length],
      [4, datos.length],
      [2, ruta.length],
      [2, 0],
    ]
    const cabecera = empaquetar([4, 0x04034b50], ...comun)
    partes.push(cabecera, ruta, datos)
    indice.push(
      empaquetar(
        ...([[4, 0x02014b50], [2, VERSION], ...comun] as [2 | 4, number][]),
        ...([2, 2, 2, 4] as const).map((tamano): [2 | 4, number] => [tamano, 0]),
        [4, desde],
      ),
      ruta,
    )
    desde += cabecera.length + ruta.length + datos.length
  }
  const largo = indice.reduce((t, { length }) => t + length, 0)
  const cantidad = archivos.length
  const fin = empaquetar(
    [4, 0x06054b50],
    [2, 0],
    [2, 0],
    [2, cantidad],
    [2, cantidad],
    [4, largo],
    [4, desde],
    [2, 0],
  )
  return new Blob([...partes, ...indice, fin] as BlobPart[])
}
