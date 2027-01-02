import { aSimple, aValor } from '../script/base.ts'
import type { Archivo, Blob, Carpeta, Celda, Hoja, Planilla } from '../script/google.ts'
import { vacio } from '../src/almacen/ejemplo.ts'

/*
 * Un Gmail, un Drive y una base de datos de mentira, para probar el script entero sin tocar nada real.
 * Solo imitan lo que el script usa.
 */

type Campos = Record<string, unknown>
type Documento = { campos: Campos; hora: number }
type Escrito = {
  update?: { name: string; fields: Campos }
  delete?: string
  currentDocument?: { exists?: boolean; updateTime?: string }
}
export type MailFalso = { id: string; de: string; asunto: string; html: string }
export type ArchivoFalso = Archivo & { nombre: string; contenido: string; borrado: boolean }
type Filas = Map<string, Celda[][]>
type BlobFalso = Blob & { nombre: string; contenido: string }

const respuesta = (codigo: number, texto: string) => ({
  getResponseCode: () => codigo,
  getContentText: () => texto,
  getBlob: () => blob(texto),
})

export function blob(contenido: string, nombre = ''): BlobFalso {
  return {
    nombre,
    contenido,
    getBytes: () => [...contenido].map((c) => c.charCodeAt(0)),
    getContentType: () => '',
    getDataAsString: () => contenido,
    setName: (otro) => blob(contenido, otro),
  }
}

export function googleDeMentira() {
  const base = new Map<string, Documento>()
  const propiedades = new Map<string, string>()
  const g = {
    mails: [] as MailFalso[],
    etiquetados: new Set<string>(),
    archivos: [] as ArchivoFalso[],
    /** El texto de cada PDF, según su contenido. */
    textos: {} as Record<string, string>,
    /** Los links que hoy no andan. */
    caidos: new Set<string>(),
    /** Por qué Google no deja abrir ninguna planilla. */
    sinPlanillas: '',
    propiedades,
    poner: (ruta: string, dato: object) => {
      reloj += 1
      const { mapValue } = aValor(dato) as { mapValue: { fields: Campos } }
      base.set(ruta, { campos: mapValue.fields, hora: reloj })
    },
    sacar: (ruta: string) => {
      const documento = base.get(ruta)
      return documento && (aSimple({ mapValue: { fields: documento.campos } } as never) as Campos)
    },
    lista: <T>(nombre: string) =>
      [...base.keys()]
        .filter((ruta) => ruta.startsWith(`${nombre}/`))
        .map((ruta) => ({ ...g.sacar(ruta), id: ruta.split('/')[1] }) as T),
  }
  let reloj = 1
  let leidos = 0
  const documentos = new Map<string, string>()

  function guardar(writes: Escrito[]) {
    const ruta = (w: Escrito) => (w.update?.name ?? w.delete ?? '').split('/documents/')[1] ?? ''
    for (const w of writes) {
      const ya = base.get(ruta(w))
      if (w.currentDocument?.exists === false && ya) {
        return respuesta(409, '{"error":{"status":"ALREADY_EXISTS"}}')
      }
      const hora = w.currentDocument?.updateTime
      if (hora && String(ya?.hora) !== hora) {
        return respuesta(400, '{"error":{"status":"FAILED_PRECONDITION"}}')
      }
    }
    reloj += 1
    for (const w of writes) {
      if (w.update) base.set(ruta(w), { campos: w.update.fields, hora: reloj })
      else base.delete(ruta(w))
    }
    const writeResults = writes.map(() => ({ updateTime: String(reloj) }))
    return respuesta(200, JSON.stringify({ writeResults, commitTime: String(reloj) }))
  }

  function fetch(url: string, opciones: { method?: string; payload?: string }) {
    const exportado = /\/files\/([^/]+)\/export/.exec(url)?.[1]
    if (exportado) return respuesta(200, documentos.get(exportado) ?? '')
    const ruta = url.split('/documents')[1]
    if (ruta === undefined) {
      return g.caidos.has(url) ? respuesta(500, '') : respuesta(200, `%PDF ${url}`)
    }
    const cuerpo = JSON.parse(opciones.payload ?? '{}')
    if (ruta === ':commit') return guardar(cuerpo.writes)
    if (ruta === ':runQuery') return respuesta(200, '[]')
    const nombre = ruta.slice(1).split('?')[0] ?? ''
    if (opciones.method === 'patch') {
      // Como en Firestore: solo cambian los campos nombrados, aunque estén adentro de otro.
      const dato = structuredClone(g.sacar(nombre) ?? {}) as Record<string, Campos>
      const nuevo = aSimple({ mapValue: { fields: cuerpo.fields } } as never) as typeof dato
      for (const [, ruta] of url.matchAll(/fieldPaths=([^&]+)/g)) {
        const [parte = '', campo] = (ruta ?? '').split('.')
        if (campo) dato[parte] = { ...dato[parte], [campo]: nuevo[parte]?.[campo] }
        else dato[parte] = nuevo[parte] ?? {}
      }
      g.poner(nombre, dato)
      return respuesta(200, '{}')
    }
    const documents = [...base]
      .filter(([r]) => r.startsWith(`${nombre}/`))
      .map(([name, d]) => ({ name, fields: d.campos, updateTime: String(d.hora) }))
    return respuesta(200, JSON.stringify({ documents }))
  }

  const carpeta: Carpeta = {
    getFilesByName: (nombre) => {
      const suyos = g.archivos.filter((a) => a.nombre === nombre)
      return { hasNext: () => suyos.length > 0, next: () => suyos.shift() as Archivo }
    },
    createFile: (pdf) => {
      const { nombre, contenido } = pdf as BlobFalso
      return archivar(nombre, contenido)
    },
  }

  const planillas = new Map<string, Filas>()
  function archivar(nombre: string, contenido: string): ArchivoFalso {
    const id = `archivo${g.archivos.length + 1}`
    const archivo: ArchivoFalso = {
      nombre,
      contenido,
      borrado: false,
      getId: () => id,
      getUrl: () => `https://drive.google.com/${id}`,
      getBlob: () => blob(contenido, nombre),
      moveTo() {},
      makeCopy(otro) {
        const copia = archivar(otro, contenido)
        planillas.set(copia.getId(), structuredClone(planillas.get(id) ?? new Map()))
        return copia
      },
      setTrashed(borrado) {
        archivo.borrado = borrado
      },
    }
    g.archivos.push(archivo)
    return archivo
  }

  function abrir(id: string): Planilla {
    const filas = planillas.get(id)
    if (!filas) throw new Error('No existe esa planilla.')
    const hoja = (nombre: string): Hoja => ({
      getName: () => nombre,
      setName(otro) {
        filas.set(otro, filas.get(nombre) ?? [])
        filas.delete(nombre)
        return hoja(otro)
      },
      clear: () => filas.set(nombre, []),
      getMaxRows: () => 1_000_000,
      getMaxColumns: () => 100,
      getLastRow: () => filas.get(nombre)?.length ?? 0,
      insertRowsAfter() {},
      insertColumnsAfter() {},
      getRange: () => {
        const rango = {
          getValues: () => filas.get(nombre) ?? [],
          setValues(valores: Celda[][]) {
            filas.set(nombre, structuredClone(valores))
            return rango
          },
          setNumberFormat: () => rango,
          setFontWeight: () => rango,
          getFormulas: () => [],
          getNotes: () => [],
          getRichTextValues: () => [],
        }
        return rango
      },
      setFrozenRows() {},
      hideSheet() {},
    })
    return {
      getId: () => id,
      getUrl: () => `https://drive.google.com/${id}`,
      getSheetByName: (nombre) => (filas.has(nombre) ? hoja(nombre) : null),
      getSheets: () => [...filas.keys()].map(hoja),
      insertSheet(nombre) {
        filas.set(nombre, [])
        return hoja(nombre)
      },
      deleteSheet: (una) => {
        filas.delete(una.getName())
      },
      setSpreadsheetLocale() {},
    }
  }

  Object.assign(globalThis, {
    UrlFetchApp: { fetch },
    ScriptApp: { getOAuthToken: () => 'prueba' },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: {
      getUuid: () => `${++leidos}`,
      newBlob: (contenido: string, _tipo?: string, nombre?: string) => blob(contenido, nombre),
      base64Decode: (texto: string) => texto,
      base64DecodeWebSafe: (texto: string) => texto,
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (nombre: string) => propiedades.get(nombre) ?? null,
        setProperty: (nombre: string, valor: string) => propiedades.set(nombre, valor),
        deleteProperty: (nombre: string) => propiedades.delete(nombre),
      }),
    },
    DriveApp: {
      getFolderById: () => carpeta,
      getFileById: (id: string) => g.archivos.find((a) => a.getId() === id),
    },
    SpreadsheetApp: {
      create(nombre: string) {
        if (g.sinPlanillas) throw new Error(g.sinPlanillas)
        const id = archivar(nombre, '').getId()
        planillas.set(id, new Map([['Hoja 1', []]]))
        return abrir(id)
      },
      openById(id: string) {
        if (g.sinPlanillas) throw new Error(g.sinPlanillas)
        return abrir(id)
      },
      flush() {},
    },
    Drive: {
      Files: {
        create: (_: object, pdf: Blob) => {
          const id = `documento${++leidos}`
          documentos.set(id, g.textos[pdf.getDataAsString()] ?? '')
          return { id }
        },
        remove() {},
      },
    },
    Gmail: {
      Users: {
        Messages: {
          list: (_: string, { q, labelIds }: { q?: string; labelIds?: string[] }) => ({
            messages: labelIds
              ? [...g.etiquetados].map((id) => ({ id }))
              : g.mails
                  .filter((m) => q?.includes(m.de))
                  .map(({ id }) => ({ id }))
                  .reverse(),
          }),
          get: (_: string, id: string) => {
            const mail = g.mails.find((m) => m.id === id)
            return {
              internalDate: String(Date.UTC(2026, 11, 1, 15)),
              payload: {
                mimeType: 'text/html',
                headers: [
                  { name: 'Subject', value: mail?.asunto },
                  { name: 'From', value: mail?.de },
                ],
                body: { data: mail?.html },
              },
            }
          },
          modify: (cambio: { addLabelIds?: string[] }, _: string, id: string) => {
            if (cambio.addLabelIds) g.etiquetados.add(id)
            else g.etiquetados.delete(id)
          },
        },
        Labels: { list: () => ({ labels: [{ id: 'L', name: 'Renty/Cargada' }] }) },
      },
    },
  })
  const { id: _, ...config } = vacio().config
  g.poner('config/general', config)
  return g
}
