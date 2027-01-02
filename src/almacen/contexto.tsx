import { createContext, type ReactNode, use, useMemo, useSyncExternalStore } from 'react'
import { avisar } from '../comun/avisos.ts'
import { esperarEnvio } from '../comun/sincronia.ts'
import { Aviso, type Datos, type Plan } from '../dominio/tipos.ts'
import {
  type Almacen,
  armarOperacion,
  deshacerOperacion,
  type Foto,
  mismoDato,
  noSeGuardo,
  type Operacion,
  RECHAZADO,
} from './almacen.ts'

const Contexto = createContext<Almacen | null>(null)

export const ConAlmacen = ({ almacen, children }: { almacen: Almacen; children: ReactNode }) => (
  <Contexto value={almacen}>{children}</Contexto>
)

export function useAlmacen(): Almacen {
  const almacen = use(Contexto)
  if (!almacen) throw new Error('Falta ConAlmacen')
  return almacen
}

export function useFoto(): Foto {
  const almacen = useAlmacen()
  return useSyncExternalStore(almacen.suscribir, almacen.leer)
}

/** Todo lo guardado. Las pantallas se dibujan recién cuando ya se leyó. */
export function useDatos(): Datos {
  const { datos } = useFoto()
  if (!datos) throw new Error('Todavía no hay datos')
  return datos
}

const mostrarError = (error: unknown) => {
  if (!(error instanceof Aviso)) reportError(error)
  avisar({
    texto: error instanceof Aviso ? error.message : 'Algo falló y no se guardó. Probá de nuevo.',
    esError: true,
  })
}

/** Lo que se espera al servidor antes de dejar seguir, si se cortó la señal justo al confirmar. */
const PACIENCIA_MS = 8000

type Opciones = {
  /** Lo que dice el aviso, si no es el mensaje del plan. `null`: sin aviso. */
  texto?: string | null
  /** Sin Deshacer en el aviso, para lo que no lo necesita. */
  sinDeshacer?: boolean
}

/** Las formas de guardar. Todas avisan si algo sale mal y devuelven si se pudo. */
export function useGuardar() {
  const almacen = useAlmacen()

  return useMemo(() => {
    const datosDeAhora = () => {
      const { datos } = almacen.leer()
      if (!datos) throw new Aviso('Todavía se están leyendo los datos.')
      return datos
    }

    function enviar(operacion: Operacion) {
      const envio = almacen.escribir(operacion)
      esperarEnvio(envio)
      return envio
    }

    /** Ya se dio por guardado: si después no se acepta, se dice qué fue. */
    function seguir(operacion: Operacion, envio: Promise<void>) {
      envio.catch(() => avisar({ texto: noSeGuardo(operacion.mensaje), queda: true }))
    }

    function deshacer(operacion: Operacion) {
      try {
        const vuelta = deshacerOperacion(datosDeAhora(), operacion)
        seguir(vuelta, enviar(vuelta))
        avisar({ texto: `Deshecho: ${operacion.mensaje}` })
        return true
      } catch (error) {
        mostrarError(error)
        return false
      }
    }

    function anunciar(operacion: Operacion, { texto, sinDeshacer }: Opciones) {
      if (texto === null) return
      avisar({
        texto: texto ?? operacion.mensaje,
        ...(!sinDeshacer && {
          accion: { nombre: 'Deshacer', hacer: () => deshacer(operacion) },
        }),
      })
    }

    return {
      deshacer,

      /** Lo de todos los días: se ve al instante, también sin conexión. */
      guardar<P extends Plan>(planear: (datos: Datos) => P, opciones: Opciones = {}): P | null {
        try {
          const datos = datosDeAhora()
          const plan = planear(datos)
          if (plan.cambios.length === 0) return plan
          const operacion = armarOperacion(datos, plan.cambios, plan.mensaje)
          seguir(operacion, enviar(operacion))
          anunciar(operacion, opciones)
          return plan
        } catch (error) {
          mostrarError(error)
          return null
        }
      },

      /**
       * Lo delicado: cerrar un mes, aceptar una boleta, cambiar un contrato. Se hace con lo último del
       * servidor, y si algo cambió desde que se mostró, no guarda y pide mirarlo de nuevo.
       */
      async guardarConConexion<P extends Plan>(
        planear: (datos: Datos) => P,
        opciones: Opciones & { mostrado?: Plan } = {},
      ): Promise<P | null> {
        try {
          await almacen.ponerseAlDia()
          const datos = datosDeAhora()
          const plan = planear(datos)
          if (opciones.mostrado && !mismoPlan(opciones.mostrado, plan)) {
            throw new Aviso('Los datos cambiaron recién. Fijate cómo quedó y confirmá de nuevo.')
          }
          if (plan.cambios.length === 0) return plan
          const operacion = armarOperacion(datos, plan.cambios, plan.mensaje)
          const envio = enviar(operacion)
          const llego = await Promise.race([
            envio.then(() => true),
            new Promise<false>((listo) => setTimeout(() => listo(false), PACIENCIA_MS)),
          ])
          if (llego) anunciar(operacion, opciones)
          else {
            // Ya quedó anotado en el dispositivo: no hay que repetirlo.
            seguir(operacion, envio)
            avisar({
              texto: `${operacion.mensaje}. Se cortó la señal: se envía solo cuando vuelva.`,
            })
          }
          return plan
        } catch (error) {
          mostrarError(esDeFirestore(error) ? new Aviso(RECHAZADO) : error)
          return null
        }
      },
    }
  }, [almacen])
}

/** El servidor no aceptó el cambio. */
const esDeFirestore = (error: unknown) => error instanceof Error && 'code' in error

/** Compara dos planes sin mirar los ids, que se generan cada vez. */
export function mismoPlan(a: Plan, b: Plan): boolean {
  const ids = (plan: Plan) => {
    const nuevos = new Map<string, string>()
    const texto = JSON.stringify(plan.cambios)
    for (const [id] of texto.matchAll(/[a-z]+-[a-z0-9]{8,9}-[a-f0-9]{8}/g)) {
      if (!nuevos.has(id)) nuevos.set(id, `nuevo${nuevos.size}`)
    }
    return JSON.parse(
      texto
        .replace(/[a-z]+-[a-z0-9]{8,9}-[a-f0-9]{8}/g, (id) => nuevos.get(id) ?? id)
        .replace(/"orden":\d+/g, '"orden":0'),
    )
  }
  return mismoDato(ids(a), ids(b))
}
