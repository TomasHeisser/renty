import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'
import { guardar, leerLista, leerTodo } from '../script/base.ts'
import type { Celda, Hoja, Planilla } from '../script/google.ts'
import { reemplazarTodo, respaldar, restaurar } from '../script/respaldo.ts'
import { LISTAS } from '../src/almacen/almacen.ts'
import { ejemplo } from '../src/almacen/ejemplo.ts'

/*
 * El respaldo de punta a punta: guarda, se rompen los datos y se restauran. La base es el emulador; la
 * planilla de Google es una imitación en memoria.
 */

const EMULADOR = `http://127.0.0.1:${process.env.EMULATOR_PORT}`
/** Lo más largo que entra en una celda de Google Sheets. */
const LARGO_DE_CELDA = 50_000

function hojaNueva(nombre: string): Hoja {
  let titulo = nombre
  let filas: Celda[][] = []
  const hoja: Hoja = {
    getName: () => titulo,
    setName: (n) => {
      titulo = n
      return hoja
    },
    clear: () => {
      filas = []
    },
    getMaxRows: () => 1000,
    getMaxColumns: () => 26,
    getLastRow: () => filas.length,
    insertRowsAfter: () => {},
    insertColumnsAfter: () => {},
    setFrozenRows: () => {},
    hideSheet: () => {},
    getRange: (_f, _c, alto, ancho) => {
      const rango = {
        getValues: () => filas.slice(0, alto).map((fila) => fila.slice(0, ancho)),
        setNumberFormat: () => rango,
        setFontWeight: () => rango,
        setValues: (valores: Celda[][]) => {
          for (const v of valores.flat()) expect(String(v).length).toBeLessThan(LARGO_DE_CELDA)
          // Como Sheets: el apóstrofo del principio no queda en el texto.
          filas = valores.map((fila) =>
            fila.map((v) => (typeof v === 'string' ? v.replace(/^'/, '') : v)),
          )
          return rango
        },
      }
      return rango as unknown as ReturnType<Hoja['getRange']>
    },
  }
  return hoja
}

const planillas: Planilla[] = []
function planillaNueva(): Planilla {
  const hojas: Hoja[] = []
  const id = `planilla${planillas.length + 1}`
  const planilla: Planilla = {
    getId: () => id,
    getUrl: () => `https://example.com/${id}`,
    getSheetByName: (nombre) => hojas.find((h) => h.getName() === nombre) ?? null,
    getSheets: () => [...hojas],
    insertSheet: (nombre) => {
      const hoja = hojaNueva(nombre)
      hojas.push(hoja)
      return hoja
    },
    deleteSheet: (hoja) => {
      hojas.splice(hojas.indexOf(hoja), 1)
    },
    setSpreadsheetLocale: () => {},
  }
  planillas.push(planilla)
  return planilla
}
const copias: string[] = []
const propiedades = new Map<string, string>()
let ids = 0

Object.assign(globalThis, {
  SpreadsheetApp: {
    create: planillaNueva,
    openById: (id: string) => planillas.find((p) => p.getId() === id),
    flush: () => {},
  },
  DriveApp: {
    getFileById: () => ({
      moveTo: () => {},
      makeCopy: (nombre: string) => {
        copias.push(nombre)
        return { getId: () => nombre }
      },
    }),
    getFolderById: () => ({}),
  },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (nombre: string) => propiedades.get(nombre) ?? null,
      setProperty: (nombre: string, valor: string) => propiedades.set(nombre, valor),
      deleteProperty: (nombre: string) => propiedades.delete(nombre),
    }),
  },
  ScriptApp: { getOAuthToken: () => 'owner' },
  Utilities: { getUuid: () => String(++ids) },
  UrlFetchApp: {
    // En Google Apps Script los pedidos esperan la respuesta: acá lo hace curl.
    fetch: (url: string, { method = 'get', payload }: { method?: string; payload?: string }) => {
      const salida = execFileSync(
        'curl',
        [
          '-s',
          ...['-X', method.toUpperCase(), '-w', '\n%{http_code}'],
          ...['-H', 'Authorization: Bearer owner', '-H', 'Content-Type: application/json'],
          ...(payload ? ['--data-binary', '@-'] : []),
          url.replace('https://firestore.googleapis.com', EMULADOR),
        ],
        { input: payload, encoding: 'utf8', maxBuffer: 1e8 },
      )
      const corte = salida.lastIndexOf('\n')
      return {
        getResponseCode: () => Number(salida.slice(corte + 1)),
        getContentText: () => salida.slice(0, corte),
      }
    },
  },
})

const ordenados = (lista: { id: string }[]) =>
  [...lista].sort((a, b) => (a.id < b.id ? -1 : 1)).map((d) => JSON.parse(JSON.stringify(d)))

it('se puede volver al último respaldo', () => {
  const datos = ejemplo('2026-12-27')
  reemplazarTodo([
    ...LISTAS.flatMap((en) =>
      datos[en].map((dato) => ({ en, id: dato.id, dato: { ...dato, v: 1 } })),
    ),
    { en: 'config', id: 'general', dato: { ...datos.config, v: 1 } },
  ])
  const antes = leerTodo()
  expect(antes.movimientos).toHaveLength(datos.movimientos.length)
  expect(respaldar('2026-12-27')).toBe('Respaldo al día.')
  expect(copias).toEqual(['Renty · Respaldo 2026-12-27'])

  // Se rompe todo: se borran movimientos y contratos, cambian montos y aparece algo que no estaba.
  const quedan = antes.movimientos.slice(0, 3)
  guardar([
    ...antes.movimientos
      .slice(3)
      .map(({ id }) => ({ en: 'movimientos', id, dato: null, si: 'cualquiera' as const })),
    ...quedan.map((m) => ({
      en: 'movimientos',
      id: m.id,
      dato: { ...m, monto: 1, v: 2 },
      si: 'cualquiera' as const,
    })),
    ...antes.contratos.map(({ id }) => ({
      en: 'contratos',
      id,
      dato: { borrado: true, v: 2 },
      si: 'cualquiera' as const,
    })),
    { en: 'ajustes', id: 'de-mas', dato: { monto: 5, v: 1 } },
    { en: 'operaciones', id: 'vieja', dato: { cambios: [] } },
  ])
  // Con los datos rotos, el respaldo bueno no se reemplaza.
  expect(() => respaldar('2026-12-28')).toThrow(/muchos menos movimientos/)

  expect(restaurar('2026-12-28')).toMatch(/^Listo: \d+ datos vueltos a cargar\.$/)
  const despues = leerTodo()
  for (const lista of LISTAS)
    expect(ordenados(despues[lista]), lista).toEqual(ordenados(antes[lista]))
  expect(despues.config).toEqual(antes.config)
  expect(leerLista('operaciones', true)).toEqual([])
})
