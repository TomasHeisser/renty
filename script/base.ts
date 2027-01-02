import type { Datos, NombreLista } from '../src/dominio/tipos.ts'

/*
 * La base de datos de Renty, con los permisos de la cuenta de Tomás. Lo que se escribe desde acá no pasa
 * por las reglas: por eso va siempre con la misma forma y sube la versión, como si lo guardara la app.
 */

const PROYECTO = 'renty-casa'
const RAIZ = `projects/${PROYECTO}/databases/(default)/documents`
const API = `https://firestore.googleapis.com/v1/${RAIZ}`

type Valor =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { arrayValue: { values?: Valor[] } }
  | { mapValue: { fields?: Record<string, Valor> } }
type Campos = Record<string, Valor>
type DocumentoCrudo = { name: string; fields?: Campos; updateTime: string }

export function aSimple(valor: Valor): unknown {
  if ('integerValue' in valor) return Number(valor.integerValue)
  if ('arrayValue' in valor) return (valor.arrayValue.values ?? []).map(aSimple)
  if ('mapValue' in valor) return deCampos(valor.mapValue.fields)
  return Object.values(valor)[0]
}
const deCampos = (campos: Campos = {}): Record<string, unknown> =>
  Object.fromEntries(Object.entries(campos).map(([clave, valor]) => [clave, aSimple(valor)]))

export function aValor(dato: unknown): Valor {
  if (dato === null) return { nullValue: null }
  if (typeof dato === 'string') return { stringValue: dato }
  if (typeof dato === 'boolean') return { booleanValue: dato }
  if (typeof dato === 'number') {
    return Number.isInteger(dato) ? { integerValue: String(dato) } : { doubleValue: dato }
  }
  if (Array.isArray(dato)) return { arrayValue: { values: dato.map(aValor) } }
  if (typeof dato === 'object') return { mapValue: { fields: aCampos(dato) } }
  throw new Error(`No sé guardar un ${typeof dato}.`)
}
const aCampos = (objeto: object): Campos =>
  Object.fromEntries(
    Object.entries(objeto)
      .filter(([, valor]) => valor !== undefined)
      .map(([clave, valor]) => [clave, aValor(valor)]),
  )

function llamar(ruta: string, cuerpo?: object, metodo?: 'patch') {
  const respuesta = UrlFetchApp.fetch(`${API}${ruta}`, {
    method: metodo ?? (cuerpo ? 'post' : 'get'),
    headers: {
      Authorization: `Bearer ${ScriptApp.getOAuthToken()}`,
      // Usa el cupo de Renty: el proyecto propio del script no tiene base de datos.
      'x-goog-user-project': PROYECTO,
    },
    ...(cuerpo && { contentType: 'application/json', payload: JSON.stringify(cuerpo) }),
    muteHttpExceptions: true,
  })
  if (respuesta.getResponseCode() !== 200) {
    // Solo el motivo: los registros del script no deben mostrar datos.
    const { error } = JSON.parse(respuesta.getContentText() || '{}')
    throw new Error(
      `La base respondió ${respuesta.getResponseCode()} (${error?.status ?? 'sin detalle'}).`,
    )
  }
  return JSON.parse(respuesta.getContentText())
}

/** Un documento y cuándo se guardó, para no pisar un cambio hecho mientras tanto. */
export type Leido = { id: string; dato: Record<string, unknown>; guardado: string }

const leido = ({ name, fields, updateTime }: DocumentoCrudo): Leido => ({
  id: name.split('/').pop() ?? '',
  dato: deCampos(fields),
  guardado: updateTime,
})

/** Lo que la app borró queda marcado: no se cuenta, salvo que se pida. */
export function leerLista(nombre: string, conBorrados = false): Leido[] {
  const todos: Leido[] = []
  let pagina = ''
  do {
    const r = llamar(`/${nombre}?pageSize=300${pagina}`)
    todos.push(...(r.documents ?? []).map(leido))
    pagina = r.nextPageToken ? `&pageToken=${encodeURIComponent(r.nextPageToken)}` : ''
  } while (pagina)
  return todos
    .filter(({ dato }) => conBorrados || !dato.borrado)
    .map(({ dato: { op: _, opAntes: __, ...dato }, ...resto }) => ({ ...resto, dato }))
}

export function pedidosPendientes(): Leido[] {
  const r: { document?: DocumentoCrudo }[] = llamar(':runQuery', {
    structuredQuery: {
      from: [{ collectionId: 'pedidos' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'estado' },
          op: 'EQUAL',
          value: { stringValue: 'pendiente' },
        },
      },
    },
  })
  return r.flatMap(({ document }) => (document ? [leido(document)] : []))
}

export type Escritura = {
  en: string
  id: string
  /** `null` lo borra. */
  dato: object | null
  /** Solo si sigue como se leyó. Sin nada, tiene que ser nuevo. `cualquiera`: no importa. */
  si?: { guardado: string } | 'cualquiera'
}

const POR_VEZ = 400

/** Cada tanda se guarda entera o no se guarda. Devuelve cuándo quedó guardada cada una. */
export function guardar(escrituras: Escritura[]): string[] {
  const guardados: string[] = []
  // Un cambio que quedó sin enviar en un dispositivo no puede apoyarse en lo que había antes de esto.
  const marca = { op: `script-${Utilities.getUuid()}`, opAntes: '' }
  for (let i = 0; i < escrituras.length; i += POR_VEZ) {
    const writes = escrituras.slice(i, i + POR_VEZ).map(({ en, id, dato, si }) => {
      const name = `${RAIZ}/${en}/${id}`
      const currentDocument =
        si === 'cualquiera' ? undefined : si ? { updateTime: si.guardado } : { exists: false }
      return {
        ...(dato
          ? { update: { name, fields: aCampos({ ...sinId(dato), ...('v' in dato && marca) }) } }
          : { delete: name }),
        ...(currentDocument && { currentDocument }),
      }
    })
    const r: { writeResults: { updateTime: string }[] } = llamar(':commit', { writes })
    guardados.push(...r.writeResults.map((w) => w.updateTime))
  }
  return guardados
}
const sinId = (dato: object) =>
  Object.fromEntries(Object.entries(dato).filter(([clave]) => clave !== 'id'))

/** Lo que la app muestra de las últimas pasadas del script. Solo cambia lo que se pasa. */
export function contarEstado(parte: 'mail' | 'respaldo', dato: object) {
  const campos = Object.keys(dato).map((campo) => `updateMask.fieldPaths=${parte}.${campo}`)
  llamar(`/servicio/estado?${campos.join('&')}`, { fields: aCampos({ [parte]: dato }) }, 'patch')
}

const LISTAS: NombreLista[] = [
  'movimientos',
  'boletas',
  'contratos',
  'alquileres',
  'ocupacion',
  'reglas',
  'cierres',
  'ajustes',
  'seguros',
  'historial',
]
export const COLECCIONES = [...LISTAS, 'config'] as const

/** Todo lo guardado, como lo usa la app. */
export function leerTodo(): Datos {
  const con = (nombre: string) => leerLista(nombre).map(({ id, dato }) => ({ ...dato, id }))
  const listas = Object.fromEntries(LISTAS.map((nombre) => [nombre, con(nombre)]))
  const config = con('config').find((c) => c.id === 'general')
  if (!config) throw new Error('Renty todavía no tiene datos.')
  return { ...listas, config } as unknown as Datos
}
