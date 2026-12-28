import { ponerHoy } from '../comun/dia.ts'
import { hoyEs } from '../dominio/fechas.ts'
import type { Datos } from '../dominio/tipos.ts'
import { enMemoria } from './almacen.ts'
import { ejemplo, vacio } from './ejemplo.ts'

/** `?hoy=2026-12-20`, `?vacio` y `?lleno` cambian con qué datos inventados arranca. */
const pedido = new URLSearchParams(location.search)
const hoy = pedido.get('hoy') ?? hoyEs()
ponerHoy(hoy)

function lleno(datos: Datos): Datos {
  const uno = datos.movimientos.find((m) => m.tipo === 'Gasto' && m.estado === 'Pagado')
  if (!uno) return datos
  const muchos = Array.from({ length: 400 }, (_, i) => ({
    ...uno,
    id: `lleno-${i}`,
    orden: 1000 + i,
    concepto: `${uno.concepto} con un nombre bastante largo para probar ${i}`,
    monto: 123_456_789_00 + i,
  }))
  return { ...datos, movimientos: [...datos.movimientos, ...muchos] }
}

const datos = pedido.has('vacio') ? vacio() : ejemplo(hoy)
window.rentyDemo = enMemoria(pedido.has('lleno') ? lleno(datos) : datos)
