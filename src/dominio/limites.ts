import { Aviso, type Cambio } from './tipos.ts'

// Lo mismo que controlan las reglas de la base: acá se avisa antes de guardar, y se entiende por qué.

const LARGOS: Record<string, number> = {
  persona: 120,
  inquilino: 120,
  proveedor: 120,
  categoria: 120,
  nombre: 120,
  telefono: 40,
  concepto: 300,
  notas: 2000,
  nota: 2000,
}
const MONTOS = new Set(['monto', 'monto1', 'monto2', 'fijo', 'banco', 'efectivo'])
const MONTO_MAXIMO = 100_000_000_000_00
export const MENSAJE_MAXIMO = 1000

export function revisarLimites(cambios: Cambio[]) {
  for (const { en, dato } of cambios) if (dato) revisar(dato, en === 'seguros' ? 120 : undefined)
}

function revisar(dato: object, largoDelConcepto?: number) {
  for (const [campo, valor] of Object.entries(dato)) {
    if (typeof valor === 'string') {
      const maximo = (campo === 'concepto' && largoDelConcepto) || LARGOS[campo]
      if (maximo && valor.length > maximo) {
        throw new Aviso(`Hay un texto demasiado largo: acortalo a ${maximo} letras.`)
      }
    } else if (typeof valor === 'number') {
      if (MONTOS.has(campo) && Math.abs(valor) > MONTO_MAXIMO) {
        throw new Aviso('Ese monto es demasiado grande: fijate si sobra un cero.')
      }
    } else if (valor && typeof valor === 'object') revisar(valor)
  }
}
