import {
  collection,
  deleteDoc,
  doc,
  type Firestore,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  waitForPendingWrites,
  writeBatch,
} from 'firebase/firestore'
import { esperarEnvio } from '../comun/sincronia.ts'
import { nuevoId } from '../dominio/ids.ts'
import { Aviso, type Config, type Datos, type NombreLista } from '../dominio/tipos.ts'
import {
  type Almacen,
  type BorradorSaldos,
  type Foto,
  LISTAS,
  type Operacion,
  type Pedido,
  RECHAZADO,
  type Servicio,
  SIN_CONEXION,
  VACIO,
} from './almacen.ts'
import { anotarEnvio, olvidarEnvio, pendientesDeEnvio } from './envios.ts'

/** Como está en la base: `op` es la operación que lo dejó así. Lo borrado queda, marcado. */
type Documento = {
  id: string
  orden?: number
  v?: number
  op?: string
  opAntes?: string
  borrado?: true
}
type Codigo = { code?: string }

const PACIENCIA_MS = 4000
const conPaciencia = <T>(promesa: Promise<T>): Promise<T> =>
  Promise.race([
    promesa,
    new Promise<never>((_, rechazar) =>
      setTimeout(() => rechazar(new Aviso(SIN_CONEXION)), PACIENCIA_MS),
    ),
  ])

/** Una operación enorme, como renombrar una categoría muy usada, no entra entera en un documento. */
const PASOS_EN_EL_REGISTRO = 300

const limpio = ({ op: _, opAntes: __, ...dato }: Documento) => dato

/** El orden en que se cargaron las cosas, siempre el mismo en todos los dispositivos. */
const enOrden = (a: Documento, b: Documento) =>
  (a.orden ?? 0) - (b.orden ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/**
 * Los datos en Firestore. Se siguen en vivo y quedan copiados en el dispositivo: abre al instante,
 * funciona sin conexión y lo que se carga en un lado aparece en el otro.
 */
export function enFirestore(db: Firestore, alRechazar: (mensaje: string) => void): Almacen {
  const listas = new Map<NombreLista, Map<string, Documento>>()
  const deCopia = new Set<string>([...LISTAS, 'config'])
  let config: (Config & Partial<Documento>) | null | undefined
  let foto: Foto = { pedidos: [], servicio: {}, borrador: null }
  let datos: Datos | undefined
  let cambiadas = new Set<NombreLista>()
  let espera: ReturnType<typeof setTimeout> | undefined
  const oyentes = new Set<() => void>()

  const poner = (cambio: Partial<Foto>) => {
    foto = { ...foto, ...cambio }
    for (const oyente of oyentes) oyente()
  }

  function publicar() {
    clearTimeout(espera)
    espera = undefined
    if (LISTAS.some((nombre) => !listas.has(nombre)) || config === undefined) return
    if (config === null) {
      // Con la copia del dispositivo vacía no se sabe si falta la conexión o los datos.
      poner({ problema: deCopia.has('config') ? 'sinConexion' : 'vacio' })
      return
    }
    const nuevos: Datos = { ...(datos ?? VACIO), config: limpio(config) as unknown as Config }
    for (const nombre of datos ? cambiadas : LISTAS) {
      const lista = [...(listas.get(nombre) as Map<string, Documento>).values()]
        .filter((dato) => !dato.borrado)
        .sort(enOrden)
        .map(limpio)
      ;(nuevos as Record<string, unknown>)[nombre] = lista
    }
    cambiadas = new Set()
    datos = nuevos
    const { problema: _, ...resto } = foto
    foto = resto
    poner({ datos })
  }

  // Un cambio toca varias listas y cada una avisa por su lado: se espera a todas, para no mostrar
  // nunca la mitad de una operación.
  const publicarPronto = () => {
    espera ??= setTimeout(publicar, 0)
  }

  const fallar = (error: Codigo) =>
    poner({ problema: error.code === 'permission-denied' ? 'sinAcceso' : 'error' })

  const conMetadatos = { includeMetadataChanges: true }

  function escuchar() {
    const cortes = LISTAS.map((nombre) =>
      onSnapshot(
        collection(db, nombre),
        conMetadatos,
        (resultado) => {
          if (resultado.metadata.fromCache) deCopia.add(nombre)
          else deCopia.delete(nombre)
          if (listas.has(nombre) && resultado.docChanges().length === 0) return
          listas.set(
            nombre,
            new Map(resultado.docs.map((d) => [d.id, { ...d.data(), id: d.id } as Documento])),
          )
          cambiadas.add(nombre)
          publicarPronto()
        },
        fallar,
      ),
    )
    cortes.push(
      onSnapshot(
        doc(db, 'config', 'general'),
        conMetadatos,
        (resultado) => {
          if (resultado.metadata.fromCache) deCopia.add('config')
          else deCopia.delete('config')
          config = resultado.exists()
            ? ({ ...resultado.data(), id: 'general' } as unknown as Config)
            : null
          publicarPronto()
        },
        fallar,
      ),
      onSnapshot(
        query(collection(db, 'operaciones'), orderBy('cuando', 'desc'), limit(1)),
        (r) => poner({ ultima: r.docs[0]?.data() as Operacion | undefined }),
        fallar,
      ),
      onSnapshot(
        query(collection(db, 'pedidos'), orderBy('creado', 'desc'), limit(12)),
        (r) => poner({ pedidos: r.docs.map((d) => ({ ...d.data(), id: d.id }) as Pedido) }),
        fallar,
      ),
      onSnapshot(
        doc(db, 'servicio', 'estado'),
        (r) => poner({ servicio: (r.data() ?? {}) as Servicio }),
        fallar,
      ),
      onSnapshot(
        doc(db, 'borradores', 'saldos'),
        (r) => poner({ borrador: (r.data() as BorradorSaldos | undefined) ?? null }),
        fallar,
      ),
    )
    revisarEnvios()
    return () => {
      for (const cortar of cortes) cortar()
    }
  }

  /** Lo que quedó por enviar la última vez: al llegar, se comprueba que el servidor lo aceptó. */
  async function revisarEnvios() {
    const pendientes = pendientesDeEnvio()
    if (pendientes.length === 0) return
    const envio = waitForPendingWrites(db)
    esperarEnvio(envio)
    try {
      await envio
      for (const { id, mensaje } of pendientes) {
        const guardada = await getDocFromServer(doc(db, 'operaciones', id))
        olvidarEnvio(id)
        if (!guardada.exists()) alRechazar(mensaje)
      }
    } catch {
      // Se cortó de nuevo: queda anotado y se mira la próxima vez.
    }
  }

  let cortar: (() => void) | undefined
  return {
    suscribir(avisar) {
      oyentes.add(avisar)
      cortar ??= escuchar()
      return () => {
        oyentes.delete(avisar)
        if (oyentes.size > 0) return
        cortar?.()
        cortar = undefined
      }
    },
    leer: () => foto,

    async escribir(operacion) {
      const comoEsta = (en: Operacion['pasos'][number]['en'], id: string) =>
        (en === 'config' ? (config ?? undefined) : listas.get(en)?.get(id)) as Documento | undefined
      for (const { en, id, antes } of operacion.pasos) {
        // Llegó algo de otro dispositivo justo antes de dibujarse: se decidió con datos viejos.
        const ahora = comoEsta(en, id)
        const vigente = ahora && !ahora.borrado ? ahora.v : undefined
        if ((antes as Documento | null)?.v !== vigente) throw new Aviso(RECHAZADO)
      }
      const tanda = writeBatch(db)
      for (const { en, id, antes, despues } of operacion.pasos) {
        const ahora = comoEsta(en, id)
        const nuevo = {
          ...(despues ?? { ...antes, borrado: true }),
          id,
          v: (ahora?.v ?? 0) + 1,
          op: operacion.id,
          opAntes: ahora?.op ?? '',
        } as Documento
        const { id: _, ...campos } = nuevo
        tanda.set(doc(db, en, id), campos)

        // Se muestra ya, sin esperar a que Firestore lo devuelva.
        if (en === 'config') config = nuevo as unknown as Config
        else {
          listas.set(en, new Map(listas.get(en)).set(id, nuevo))
          cambiadas.add(en)
        }
      }
      const registrada =
        operacion.pasos.length > PASOS_EN_EL_REGISTRO ? { ...operacion, pasos: [] } : operacion
      tanda.set(doc(db, 'operaciones', operacion.id), registrada)
      foto = { ...foto, ultima: registrada }
      publicar()

      anotarEnvio(operacion)
      try {
        await tanda.commit()
      } catch (error) {
        olvidarEnvio(operacion.id)
        // Firestore vuelve solo a lo que había antes.
        throw error
      }
      olvidarEnvio(operacion.id)
    },

    async ponerseAlDia() {
      if (globalThis.navigator?.onLine === false) throw new Aviso(SIN_CONEXION)
      try {
        await conPaciencia(waitForPendingWrites(db))
        await conPaciencia(getDocFromServer(doc(db, 'config', 'general')))
      } catch {
        throw new Aviso(SIN_CONEXION)
      }
      if (deCopia.size > 0) throw new Aviso(SIN_CONEXION)
      if (espera) publicar()
    },

    async pedir(pedido) {
      if (globalThis.navigator?.onLine === false) throw new Aviso(SIN_CONEXION)
      const id = nuevoId('pedido')
      await setDoc(doc(db, 'pedidos', id), {
        ...pedido,
        estado: 'pendiente',
        creado: Date.now(),
      })
    },

    guardarBorrador(borrador) {
      poner({ borrador })
      const donde = doc(db, 'borradores', 'saldos')
      const enviado = borrador ? setDoc(donde, borrador) : deleteDoc(donde)
      // Es un borrador: si no llega, no se pierde nada importante.
      enviado.catch(() => {})
    },
  }
}
