import { aplicar } from '../dominio/contratos.ts'
import { nuevoId } from '../dominio/ids.ts'
import { MENSAJE_MAXIMO, revisarLimites } from '../dominio/limites.ts'
import { Aviso, type Cambio, type Config, type Datos, type NombreLista } from '../dominio/tipos.ts'

/** Un cambio con lo que había antes y lo que quedó. */
export type Paso = { en: Cambio['en']; id: string; antes: object | null; despues: object | null }

/** Cada vez que se guarda queda una operación: sirve para deshacerla y para saber que llegó. */
export type Operacion = {
  id: string
  cuando: number
  mensaje: string
  pasos: Paso[]
  /** El id de la operación que deshizo. */
  deshace?: string
}

/** Algo que la app le pide al script de Google, que lee el mail y el Drive. */
export type Pedido = {
  id: string
  tipo: 'buscar' | 'pdf' | 'respaldo'
  estado: 'pendiente' | 'hecho' | 'error'
  creado: number
  nombre?: string
  /** El PDF en base64. El script lo borra al guardarlo en Drive. */
  pdf?: string
  respuesta?: string
}

/** Lo que cuenta el script de sus últimas pasadas. */
export type Servicio = {
  mail?: { cuando: number; texto: string }
  /** `error`: por qué falló el último intento. El anterior sigue estando. */
  respaldo?: { cuando?: number; link?: string; error?: string }
}

export type BorradorSaldos = { banco: string; efectivo: string }

export type Foto = {
  /** Sin datos mientras se leen por primera vez. */
  datos?: Datos
  problema?: 'sinAcceso' | 'sinConexion' | 'vacio' | 'error'
  ultima?: Operacion | undefined
  pedidos: Pedido[]
  servicio: Servicio
  borrador: BorradorSaldos | null
}

export type Almacen = {
  suscribir: (avisar: () => void) => () => void
  leer: () => Foto
  /**
   * Se ve al instante. La promesa termina cuando el servidor lo recibió, o falla si lo rechazó.
   */
  escribir: (operacion: Operacion) => Promise<void>
  /** Falla si no hay conexión o quedan cambios sin enviar: lo delicado se decide con lo último. */
  ponerseAlDia: () => Promise<void>
  pedir: (pedido: Pick<Pedido, 'tipo' | 'nombre' | 'pdf'>) => Promise<void>
  guardarBorrador: (borrador: BorradorSaldos | null) => void
}

export const RECHAZADO =
  'Eso cambió desde otro dispositivo y no se guardó. Fijate cómo quedó y hacelo de nuevo.'
/** Algo que ya se veía guardado y el servidor no aceptó. Dice qué fue, para poder rehacerlo. */
export const noSeGuardo = (mensaje: string) =>
  `No se guardó: ${mensaje}. Cambió desde otro dispositivo: fijate cómo quedó y hacelo de nuevo.`
export const SIN_CONEXION =
  'Para esto hace falta conexión. Conectate y probá de nuevo: no se guardó nada.'

type ConVersion = { id: string; v?: number }

export const actual = (datos: Datos, en: Cambio['en'], id: string): ConVersion | null =>
  en === 'config'
    ? datos.config
    : ((datos[en as NombreLista] as ConVersion[]).find((x) => x.id === id) ?? null)

/** Arma la operación con unos cambios. Cada dato sube su versión, así nada pisa lo de otro lado. */
export function armarOperacion(
  datos: Datos,
  cambios: Cambio[],
  mensaje: string,
  deshace?: string,
  ahora = Date.now(),
): Operacion {
  revisarLimites(cambios)
  const pasos = cambios.map(({ en, id, dato }): Paso => {
    const antes = actual(datos, en, id)
    return { en, id, antes, despues: dato && { ...dato, v: (antes?.v ?? 0) + 1 } }
  })
  return {
    id: nuevoId('op', ahora),
    cuando: ahora,
    mensaje: mensaje.slice(0, MENSAJE_MAXIMO),
    pasos,
    ...(deshace && { deshace }),
  }
}

export const cambiosDe = (operacion: Operacion) =>
  operacion.pasos.map(({ en, id, despues }) => ({ en, id, dato: despues }) as Cambio)

const sinVersion = (dato: object | null) => {
  if (!dato) return null
  const { v: _, ...resto } = dato as ConVersion
  return resto
}
/** Compara datos sin mirar el orden de sus campos, que Firestore no conserva. */
export const mismoDato = (a: unknown, b: unknown): boolean => ordenado(a) === ordenado(b)
const ordenado = (x: unknown): string =>
  JSON.stringify(x, (_, valor) =>
    valor && typeof valor === 'object' && !Array.isArray(valor)
      ? Object.fromEntries(Object.entries(valor).sort(([a], [b]) => (a < b ? -1 : 1)))
      : valor,
  ) ?? 'null'

const MINUTOS_PARA_DESHACER = 10

/** Si la última operación todavía se puede deshacer. */
export const seDeshace = (operacion: Operacion | undefined, ahora = Date.now()) =>
  operacion !== undefined &&
  !operacion.deshace &&
  operacion.pasos.length > 0 &&
  ahora - operacion.cuando < MINUTOS_PARA_DESHACER * 60_000

/** Vuelve todo a como estaba, si nada de eso cambió después. */
export function deshacerOperacion(datos: Datos, operacion: Operacion): Operacion {
  for (const { en, id, despues } of operacion.pasos) {
    if (!mismoDato(sinVersion(actual(datos, en, id)), sinVersion(despues))) {
      throw new Aviso('Después se guardó otra cosa sobre lo mismo, así que no se puede deshacer.')
    }
  }
  const cambios = operacion.pasos.map(({ en, id, antes }) => ({ en, id, dato: antes }) as Cambio)
  return armarOperacion(datos, cambios, `Deshecho: ${operacion.mensaje}`, operacion.id)
}

export const VACIO: Omit<Datos, 'config'> = {
  movimientos: [],
  boletas: [],
  contratos: [],
  alquileres: [],
  ocupacion: [],
  reglas: [],
  cierres: [],
  ajustes: [],
  seguros: [],
  historial: [],
}
export const LISTAS = Object.keys(VACIO) as NombreLista[]
export type { Config }

/** Un almacén que vive en memoria: para las pruebas y para la demostración. */
export function enMemoria(inicial: Datos): Almacen {
  let foto: Foto = { datos: inicial, pedidos: [], servicio: {}, borrador: null }
  const oyentes = new Set<() => void>()
  const poner = (cambio: Partial<Foto>) => {
    foto = { ...foto, ...cambio }
    for (const oyente of oyentes) oyente()
  }
  return {
    suscribir(avisar) {
      oyentes.add(avisar)
      return () => oyentes.delete(avisar)
    },
    leer: () => foto,
    async escribir(operacion) {
      // Una copia, como si hubiera ido y vuelto del servidor.
      const copia = JSON.parse(JSON.stringify(operacion)) as Operacion
      poner({ datos: aplicar(foto.datos as Datos, cambiosDe(copia)), ultima: copia })
    },
    async ponerseAlDia() {},
    async pedir(pedido) {
      const nuevo: Pedido = {
        ...pedido,
        id: nuevoId('pedido'),
        estado: 'hecho',
        creado: Date.now(),
        respuesta: 'En la demostración no se lee el mail ni el Drive.',
      }
      poner({ pedidos: [nuevo, ...foto.pedidos] })
    },
    guardarBorrador: (borrador) => poner({ borrador }),
  }
}
