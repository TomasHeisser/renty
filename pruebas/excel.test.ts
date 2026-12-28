import { expect, it } from 'vitest'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { armarExcel } from '../src/comun/excel.ts'
import { aHojas, type HojaNueva } from '../src/dominio/hojas.ts'
import { HOY } from './ayuda.ts'

// El archivo no va comprimido: se puede leer como texto.
const leer = (hojas: HojaNueva[]) => armarExcel(hojas).text()

it('el Excel tiene una hoja por lista y todos los movimientos', async () => {
  const datos = ejemplo(HOY)
  const hojas = aHojas(datos)
  const archivo = await leer(hojas)
  expect(archivo.startsWith('PK')).toBe(true)
  for (const { nombre } of hojas) expect(archivo).toContain(`<sheet name="${nombre}"`)
  const [, movimientos = ''] = archivo.split('<worksheet ')
  expect(movimientos.split('</worksheet>')[0]?.match(/<row /g)).toHaveLength(
    datos.movimientos.length + 1,
  )
})

it('la plata, las fechas y los textos quedan como lo que son', async () => {
  const archivo = await leer([
    {
      nombre: 'Uno & dos',
      formas: ['fecha', 'plata', 'texto'],
      filas: [
        ['Fecha', 'Monto', 'Nota'],
        [new Date(2026, 11, 28), 1234.5, '=1+1 <b> ñ\u0000'],
      ],
    },
  ])
  expect(archivo).toContain('name="Uno &amp; dos"')
  expect(archivo).toContain('<c r="A2" s="2"><v>46384</v></c>')
  expect(archivo).toContain('<c r="B2" s="3"><v>1234.5</v></c>')
  expect(archivo).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1 &lt;b&gt; ñ</t>')
  expect(archivo).not.toContain('<f>')
})
