// Lo que se usa de Google Apps Script. Los tipos oficiales sumarían una dependencia para esto solo.

export type Blob = {
  getBytes(): number[]
  getContentType(): string | null
  getDataAsString(juego?: string): string
  setName(nombre: string): Blob
}
type Respuesta = {
  getResponseCode(): number
  getContentText(juego?: string): string
  getBlob(): Blob
}
type OpcionesDeRed = {
  method?: 'get' | 'post' | 'patch' | 'delete'
  headers?: Record<string, string>
  contentType?: string
  payload?: string
  muteHttpExceptions: true
}

export type Celda = string | number | boolean | Date
export type Rango = {
  getValues(): Celda[][]
  getFormulas(): string[][]
  getNotes(): string[][]
  getRichTextValues(): ({ getLinkUrl(): string | null } | null)[][]
  setValues(valores: Celda[][]): Rango
  setNumberFormat(formato: string): Rango
  setFontWeight(grosor: 'bold'): Rango
}
export type Hoja = {
  getName(): string
  setName(nombre: string): Hoja
  clear(): void
  getMaxRows(): number
  getMaxColumns(): number
  getLastRow(): number
  insertRowsAfter(fila: number, cuantas: number): void
  insertColumnsAfter(columna: number, cuantas: number): void
  getRange(fila: number, columna: number, filas: number, columnas: number): Rango
  setFrozenRows(cuantas: number): void
  hideSheet(): void
}
export type Planilla = {
  getId(): string
  getUrl(): string
  getSheetByName(nombre: string): Hoja | null
  getSheets(): Hoja[]
  insertSheet(nombre: string, posicion: number): Hoja
  deleteSheet(hoja: Hoja): void
  setSpreadsheetLocale(idioma: string): void
}

export type Archivo = {
  getId(): string
  getUrl(): string
  getBlob(): Blob
  moveTo(carpeta: Carpeta): void
  makeCopy(nombre: string, carpeta: Carpeta): Archivo
  setTrashed(borrado: boolean): void
}
export type Carpeta = {
  getFilesByName(nombre: string): { hasNext(): boolean; next(): Archivo }
  createFile(contenido: Blob): Archivo
}

type Disparador = { getHandlerFunction(): string }
type Horario = {
  timeBased(): Horario
  everyMinutes(cuantos: number): Horario
  create(): Disparador
}

type CuerpoDeMail = { data?: string | number[]; size?: number; attachmentId?: string }
export type ParteDeMail = {
  mimeType?: string
  filename?: string
  headers?: { name: string; value: string }[]
  body?: CuerpoDeMail
  parts?: ParteDeMail[]
}
type Lista<T extends string, U> = { [clave in T]?: U[] }

declare global {
  var SpreadsheetApp: {
    create(nombre: string): Planilla
    openById(id: string): Planilla
    flush(): void
  }
  var DriveApp: {
    getFolderById(id: string): Carpeta
    getFileById(id: string): Archivo
  }
  var Drive: {
    Files: {
      create(
        datos: { name: string; mimeType: string },
        contenido: Blob,
        opciones: { ocrLanguage: string },
      ): { id: string }
      remove(id: string): void
    }
  }
  var Gmail: {
    Users: {
      Messages: {
        list(
          quien: 'me',
          opciones: { q?: string; labelIds?: string[]; maxResults: number },
        ): Lista<'messages', { id: string }>
        get(
          quien: 'me',
          id: string,
          opciones: { format: 'full' },
        ): { internalDate: string; payload: ParteDeMail }
        modify(
          cambio: { addLabelIds?: string[]; removeLabelIds?: string[] },
          quien: 'me',
          id: string,
        ): void
        Attachments: { get(quien: 'me', mail: string, id: string): { data: string | number[] } }
      }
      Labels: {
        list(quien: 'me'): Lista<'labels', { id: string; name: string }>
        create(etiqueta: { name: string }, quien: 'me'): { id: string }
      }
    }
  }
  var UrlFetchApp: { fetch(url: string, opciones: OpcionesDeRed): Respuesta }
  var ScriptApp: {
    getOAuthToken(): string
    getProjectTriggers(): Disparador[]
    deleteTrigger(disparador: Disparador): void
    newTrigger(funcion: string): Horario
  }
  var LockService: {
    getScriptLock(): { tryLock(espera: number): boolean; releaseLock(): void }
  }
  var PropertiesService: {
    getScriptProperties(): {
      getProperty(nombre: string): string | null
      setProperty(nombre: string, valor: string): void
      deleteProperty(nombre: string): void
    }
  }
  var Utilities: {
    newBlob(contenido: string | number[], tipo?: string, nombre?: string): Blob
    getUuid(): string
    base64Decode(texto: string): number[]
    base64DecodeWebSafe(texto: string): number[]
  }
}
