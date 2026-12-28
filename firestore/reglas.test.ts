import { readFileSync } from 'node:fs'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
  type TokenOptions,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  disableNetwork,
  doc,
  enableNetwork,
  type Firestore,
  getDoc,
  getDocs,
  setDoc,
  waitForPendingWrites,
  writeBatch,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  type Almacen,
  armarOperacion,
  cambiosDe,
  deshacerOperacion,
  LISTAS,
  mismoDato,
} from '../src/almacen/almacen.ts'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { enFirestore } from '../src/almacen/firestore.ts'
import { guardarCategoria, guardarOcupacion, guardarSeguro } from '../src/dominio/ajustes.ts'
import { aceptar } from '../src/dominio/boletas.ts'
import { cerrar, guardarAjuste, guardarControl, reabrir } from '../src/dominio/cierre.ts'
import { cargar, cobrar, pagar } from '../src/dominio/cobros.ts'
import { alta, aplicar, baja, crearAlquileres } from '../src/dominio/contratos.ts'
import type { Datos, Plan } from '../src/dominio/tipos.ts'

const guardado = new Map<string, string>()
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => guardado.get(k) ?? null,
    setItem: (k: string, v: string) => guardado.set(k, v),
    removeItem: (k: string) => guardado.delete(k),
  },
})

const HOY = '2026-12-27'
const DUENO = 'alguien@example.com'
let entorno: RulesTestEnvironment

const comoDueno = () =>
  entorno
    .authenticatedContext('tomas', {
      email: DUENO,
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    } as TokenOptions)
    .firestore() as unknown as Firestore

beforeAll(async () => {
  entorno = await initializeTestEnvironment({
    projectId: 'demo-renty',
    firestore: {
      host: '127.0.0.1',
      port: Number(process.env.EMULATOR_PORT),
      rules: readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8'),
    },
  })
})
afterAll(() => entorno.cleanup())

async function sembrar(datos: Datos) {
  await entorno.withSecurityRulesDisabled(async (contexto) => {
    const db = contexto.firestore() as unknown as Firestore
    const tanda = writeBatch(db)
    for (const lista of LISTAS) {
      for (const { id, ...campos } of datos[lista]) {
        tanda.set(doc(db, lista, id), JSON.parse(JSON.stringify({ ...campos, v: 1 })))
      }
    }
    const { id: _, ...config } = datos.config
    tanda.set(doc(db, 'config', 'general'), { ...config, v: 1 })
    await tanda.commit()
  })
}

beforeEach(async () => {
  await entorno.clearFirestore()
  await sembrar(ejemplo(HOY))
})

describe('quién entra', () => {
  const intentos: [string, () => Firestore][] = [
    ['sin sesión', () => entorno.unauthenticatedContext().firestore() as unknown as Firestore],
    ...(
      [
        ['otra cuenta', { email: 'otra@gmail.com', email_verified: true }, 'google.com'],
        ['un email sin verificar', { email: DUENO, email_verified: false }, 'google.com'],
        ['sin entrar con Google', { email: DUENO, email_verified: true }, 'password'],
      ] as const
    ).map(
      ([caso, token, proveedor]) =>
        [
          caso,
          () =>
            entorno
              .authenticatedContext('x', {
                ...token,
                firebase: { sign_in_provider: proveedor },
              } as TokenOptions)
              .firestore() as unknown as Firestore,
        ] as [string, () => Firestore],
    ),
  ]
  it.each(intentos)('%s no lee ni guarda', async (_, abrir) => {
    const db = abrir()
    for (const lista of [...LISTAS, 'operaciones', 'pedidos', 'borradores', 'servicio']) {
      await assertFails(getDocs(collection(db, lista)))
    }
    await assertFails(getDoc(doc(db, 'config', 'general')))
    await assertFails(setDoc(doc(db, 'borradores', 'saldos'), { banco: '1', efectivo: '2' }))
  })

  it('Tomás lee todo', async () => {
    const db = comoDueno()
    for (const lista of LISTAS) await assertSucceeds(getDocs(collection(db, lista)))
  })
})

/** Espera a que el almacén tenga datos. */
async function abrir(db = comoDueno()): Promise<{ almacen: Almacen; cerrar: () => void }> {
  const almacen = enFirestore(db, () => {})
  const cerrarlo = await new Promise<() => void>((listo) => {
    const cortar = almacen.suscribir(() => almacen.leer().datos && setTimeout(listo, 0, cortar))
  })
  return { almacen, cerrar: cerrarlo }
}

describe('guardar', () => {
  it('todo lo que hace la app pasa las reglas y queda igual que en memoria', async () => {
    const { almacen, cerrar: cortar } = await abrir()
    const leer = () => almacen.leer().datos as Datos
    let memoria = leer()

    const hacer = async (planear: (d: Datos) => Plan) => {
      const plan = planear(leer())
      expect(plan.cambios.length).toBeGreaterThan(0)
      const operacion = armarOperacion(leer(), plan.cambios, plan.mensaje)
      await almacen.escribir(operacion)
      memoria = aplicar(memoria, cambiosDe(operacion))
      return operacion
    }

    const base = { fecha: HOY, categoria: 'Auto', unidad: 'General', cuenta: 'Banco' as const }
    await hacer((d) => cargar(d, { tipo: 'Gasto', monto: 2200000, concepto: 'Nafta', ...base }))
    const deudor = leer().movimientos.find((m) => m.tipo === 'Ingreso' && m.estado === 'Pendiente')
    if (!deudor) throw new Error('El ejemplo no tiene deudas')
    await hacer((d) =>
      cobrar(
        d,
        {
          persona: deudor.persona,
          fecha: HOY,
          ids: null,
          descuentos: [],
          banco: Math.round(deudor.monto / 4),
          efectivo: Math.round(deudor.monto / 4),
        },
        HOY,
      ),
    )
    const gasto = leer().movimientos.find((m) => m.tipo === 'Gasto' && m.estado === 'Pendiente')
    if (gasto) {
      await hacer((d) =>
        pagar(d, { items: [{ id: gasto.id, monto: 100000 }], fecha: HOY, cuenta: 'Efectivo' }),
      )
    }
    await hacer((d) => guardarControl(d, { banco: 100000000, efectivo: 5000000 }, HOY))
    const revisar = leer().boletas.filter((b) => b.estado === 'porRevisar')
    if (revisar.length > 0) {
      await hacer((d) =>
        aceptar(
          d,
          revisar.map((b) => b.id),
          { aunqueNoCoincida: true },
        ),
      )
    }
    await hacer((d) =>
      guardarAjuste(d, null, { fecha: HOY, monto: -500000, cuenta: 'Banco', nota: 'Prueba' }),
    )
    await hacer((d) =>
      guardarOcupacion(d, null, {
        desde: '2027-01-01',
        unidad: 'Depto 2',
        personas: 1,
        calefactor: false,
        notas: '',
      }),
    )
    await hacer((d) =>
      guardarCategoria(d, null, { nombre: 'Veterinaria', tipo: 'Gasto', uso: 'El perro' }),
    )
    await hacer((d) =>
      guardarSeguro(d, null, {
        concepto: 'Seguro moto',
        proveedor: 'Una',
        desde: '',
        hasta: '2027-06-01',
        monto: 100,
        notas: '',
      }),
    )
    await hacer(
      (d) =>
        alta(d, {
          unidad: 'Depto 3',
          inquilino: 'Alguien Nuevo',
          telefono: '3496 400000',
          entrada: '2027-01-15',
          monto: 30000000,
          indice: 'ICL',
          personas: 2,
          medioMes: true,
        }) as Plan,
    )
    const nuevo = leer().contratos.find((c) => c.inquilino === 'Alguien Nuevo')
    await hacer((d) => baja(d, nuevo?.id ?? '', '2027-01-31', HOY))
    await hacer((d) => crearAlquileres(d, '2027-02'))
    const cierre = await hacer((d) =>
      cerrar(
        d,
        {
          mes: '2026-12',
          real: { banco: 90000000, efectivo: 4000000 },
          preparar: true,
          aunqueNoTermino: true,
        },
        HOY,
      ),
    )
    await hacer((d) => reabrir(d, '2026-12'))
    expect(cierre.pasos.length).toBeGreaterThan(0)

    // Lo que devuelve el servidor es lo mismo que se calculó acá.
    await new Promise((r) => setTimeout(r, 300))
    for (const lista of LISTAS)
      expect(mismoDato(leer()[lista], ordenar(memoria[lista] as { id: string }[]))).toBe(true)
    expect(mismoDato(leer().config, memoria.config)).toBe(true)
    cortar()
  })

  it('deshacer deja todo como estaba, y otra vez se puede guardar', async () => {
    const { almacen, cerrar: cortar } = await abrir()
    const leer = () => almacen.leer().datos as Datos
    const sinVersiones = (d: Datos) =>
      LISTAS.map((l) => d[l].map(({ v: _, ...resto }: { v?: number }) => resto))
    const antes = sinVersiones(leer())
    const pendientes = leer()
      .movimientos.filter((m) => m.estado === 'Pendiente' && m.tipo === 'Gasto')
      .map((m) => ({ id: m.id }))
    const plan = pagar(leer(), { items: pendientes, fecha: HOY, cuenta: 'Banco' })
    const operacion = armarOperacion(leer(), plan.cambios, plan.mensaje)
    await almacen.escribir(operacion)
    expect(mismoDato(sinVersiones(leer()), antes)).toBe(false)
    await almacen.escribir(deshacerOperacion(leer(), operacion))
    expect(mismoDato(sinVersiones(leer()), antes)).toBe(true)
    cortar()
  })

  it('renombrar una categoría muy usada, también en el historial', async () => {
    const datos = ejemplo(HOY)
    const [uno] = datos.movimientos
    if (!uno) throw new Error('Sin movimientos')
    const { vinculo: _, ...molde } = uno
    datos.config.categorias.push({ nombre: 'Jardín', tipo: 'Gasto', uso: '' })
    for (let i = 0; i < 700; i++) {
      datos.movimientos.push({ ...molde, id: `m-${i}`, categoria: 'Jardín' })
    }
    datos.historial.push({
      id: '2026-10',
      filas: [{ tipo: 'Gasto', categoria: 'Jardín', monto: 100, detalle: '' }],
    })
    await entorno.clearFirestore()
    await sembrar(datos)
    const { almacen, cerrar: cortar } = await abrir()
    const leer = () => almacen.leer().datos as Datos
    const vieja = leer().config.categorias.find((c) => c.nombre === 'Jardín')
    if (!vieja) throw new Error('Falta')
    const plan = guardarCategoria(leer(), 'Jardín', { ...vieja, nombre: 'Plantas' })
    await almacen.escribir(armarOperacion(leer(), plan.cambios, plan.mensaje))
    await new Promise((r) => setTimeout(r, 300))
    expect(leer().movimientos.filter((m) => m.categoria === 'Plantas')).toHaveLength(700)
    expect(leer().historial.at(-1)?.filas[0]?.categoria).toBe('Plantas')
    cortar()
  })

  it('lo borrado vuelve al deshacer', async () => {
    const { almacen, cerrar: cortar } = await abrir()
    const leer = () => almacen.leer().datos as Datos
    const uno = leer().seguros[0]
    if (!uno) throw new Error('El ejemplo no tiene seguro')
    const operacion = armarOperacion(leer(), [{ en: 'seguros', id: uno.id, dato: null }], 'Borrar')
    await almacen.escribir(operacion)
    expect(leer().seguros).toHaveLength(0)
    await almacen.escribir(deshacerOperacion(leer(), operacion))
    expect(leer().seguros).toHaveLength(1)
    cortar()
  })

  it('si otro dispositivo guardó antes, rechaza el cambio entero', async () => {
    const uno = await abrir()
    const datos = uno.almacen.leer().datos as Datos
    const m = datos.movimientos[0]
    if (!m) throw new Error('Sin movimientos')
    const cambiar = (notas: string) =>
      armarOperacion(datos, [{ en: 'movimientos', id: m.id, dato: { ...m, notas } }], notas)
    const otro = armarOperacion(
      datos,
      [
        { en: 'movimientos', id: m.id, dato: { ...m, notas: 'tarde' } },
        {
          en: 'ajustes',
          id: 'nuevo',
          dato: {
            id: 'nuevo',
            fecha: HOY,
            mes: '2026-12',
            monto: 100,
            cuenta: 'Banco',
            nota: '',
            origen: 'manual',
          },
        },
      ],
      'tarde',
    )
    await uno.almacen.escribir(cambiar('primero'))
    const dos = enFirestore(comoDueno(), () => {})
    await expect(dos.escribir(otro)).rejects.toThrow()
    await new Promise((r) => setTimeout(r, 200))
    const quedo = uno.almacen.leer().datos as Datos
    expect(quedo.movimientos.find((x) => x.id === m.id)?.notas).toBe('primero')
    expect(quedo.ajustes.some((a) => a.id === 'nuevo')).toBe(false)
    uno.cerrar()
  })
})

describe('dos dispositivos, uno sin señal', () => {
  const ALQUILER = 51000000
  /** Los dos ven un alquiler sin cobrar, y el teléfono se queda sin señal. */
  async function dosDispositivos(antes?: (d: Datos) => Plan) {
    const dbTelefono = comoDueno()
    const mac = await abrir()
    const leerMac = () => mac.almacen.leer().datos as Datos
    const modelo = leerMac().movimientos.find((m) => m.vinculo?.de === 'contrato')
    if (!modelo) throw new Error('El ejemplo no tiene alquileres')
    const { vinculo: _, v: __, ...resto } = modelo
    const hacer = (almacen: Almacen, plan: Plan) =>
      almacen.escribir(armarOperacion(almacen.leer().datos as Datos, plan.cambios, plan.mensaje))
    const persona = 'Prueba Dos'
    await hacer(mac.almacen, {
      mensaje: 'Alquiler',
      cambios: [
        {
          en: 'movimientos',
          id: 'alq',
          dato: { ...resto, id: 'alq', persona, monto: ALQUILER, estado: 'Pendiente', cuenta: '' },
        },
      ],
    })
    if (antes) await hacer(mac.almacen, antes(leerMac()))
    const telefono = await abrir(dbTelefono)
    await new Promise((r) => setTimeout(r, 200))
    await disableNetwork(dbTelefono)
    const suyos = (almacen: Almacen) =>
      (almacen.leer().datos as Datos).movimientos.filter((m) => m.persona === persona)
    const cobro = (monto: number) => (d: Datos) =>
      cobrar(d, { persona, fecha: HOY, ids: null, descuentos: [], banco: monto, efectivo: 0 }, HOY)
    return {
      mac: mac.almacen,
      telefono: telefono.almacen,
      suyos,
      cobro,
      /** Guarda y sigue: sin señal, el envío no termina. */
      enEl(almacen: Almacen, planear: (d: Datos) => Plan) {
        const envio = hacer(almacen, planear(almacen.leer().datos as Datos))
        envio.catch(() => {})
        return envio
      },
      nota: (id: string, notas: string) => (d: Datos) => {
        const m = d.movimientos.find((x) => x.id === id)
        if (!m) throw new Error(`Falta ${id}`)
        return {
          mensaje: 'Nota',
          cambios: [{ en: 'movimientos', id, dato: { ...m, notas } }],
        } as Plan
      },
      async vuelveLaSenal() {
        await enableNetwork(dbTelefono)
        await waitForPendingWrites(dbTelefono).catch(() => {})
        await new Promise((r) => setTimeout(r, 400))
        mac.cerrar()
        telefono.cerrar()
        return suyos(mac.almacen)
      },
    }
  }
  const cobrado = (ms: { estado: string; monto: number }[]) =>
    ms.filter((m) => m.estado === 'Cobrado').reduce((t, m) => t + m.monto, 0)
  const total = (ms: { monto: number }[]) => ms.reduce((t, m) => t + m.monto, 0)

  it('deshacer un cobro rechazado no borra el del otro', async () => {
    const x = await dosDispositivos()
    x.enEl(x.telefono, x.cobro(ALQUILER))
    x.telefono
      .escribir(
        deshacerOperacion(
          x.telefono.leer().datos as Datos,
          x.telefono.leer().ultima as Parameters<typeof deshacerOperacion>[1],
        ),
      )
      .catch(() => {})
    await x.enEl(x.mac, x.cobro(ALQUILER))
    expect(cobrado(await x.vuelveLaSenal())).toBe(ALQUILER)
  })

  it('lo que se apoya en un cambio rechazado se rechaza también', async () => {
    const x = await dosDispositivos()
    x.enEl(x.telefono, x.cobro(10000000))
    x.enEl(x.telefono, x.nota('alq', 'desde el teléfono'))
    await x.enEl(x.mac, x.nota('alq', 'desde la Mac'))
    const quedo = await x.vuelveLaSenal()
    expect(total(quedo)).toBe(ALQUILER)
    expect(quedo[0]?.notas).toBe('desde la Mac')
  })

  it('una parte que ya se juntó no revive', async () => {
    const x = await dosDispositivos((d) => x0(d, 10000000))
    const parte = x.suyos(x.telefono).find((m) => m.estado === 'Cobrado')
    x.enEl(x.telefono, x.nota(parte?.id ?? '', 'sin señal'))
    await x.enEl(x.mac, x.cobro(ALQUILER - 10000000))
    const quedo = await x.vuelveLaSenal()
    expect([total(quedo), cobrado(quedo)]).toEqual([ALQUILER, ALQUILER])
  })

  it('juntar no se lleva puesta una corrección del otro', async () => {
    const x = await dosDispositivos((d) => x0(d, 10000000))
    const parte = x.suyos(x.mac).find((m) => m.estado === 'Cobrado')
    const saldo = x.suyos(x.mac).find((m) => m.estado === 'Pendiente')
    x.enEl(x.telefono, x.cobro(ALQUILER - 10000000))
    await x.enEl(x.mac, x.nota(saldo?.id ?? '', 'corregido'))
    const quedo = await x.vuelveLaSenal()
    expect([total(quedo), cobrado(quedo)]).toEqual([ALQUILER, 10000000])
    expect(quedo.some((m) => m.id === parte?.id)).toBe(true)
  })
  const x0 = (d: Datos, monto: number) =>
    cobrar(
      d,
      {
        persona: 'Prueba Dos',
        fecha: HOY,
        ids: null,
        descuentos: [],
        banco: monto,
        efectivo: 0,
      },
      HOY,
    )
})

const ordenar = <T extends { id: string; orden?: number }>(lista: T[]) =>
  [...lista].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || (a.id < b.id ? -1 : 1))

describe('lo que ya está cargado', () => {
  it('se puede corregir entero desde la app', async () => {
    const datos = ejemplo(HOY)
    const db = comoDueno()
    for (const lista of LISTAS) {
      for (const { id, ...campos } of datos[lista]) {
        const dato = JSON.parse(JSON.stringify({ ...campos, v: 2, op: 'op-1', opAntes: '' }))
        await assertSucceeds(setDoc(doc(db, lista, id), dato)).catch((error) => {
          throw new Error(`${lista}/${id}: ${error.message}`)
        })
      }
    }
    const { id: _, ...config } = datos.config
    await assertSucceeds(
      setDoc(doc(db, 'config', 'general'), { ...config, v: 2, op: 'op-1', opAntes: '' }),
    )
  })
})

describe('lo que no se puede guardar', () => {
  const malos: [string, string, object][] = [
    ['un monto con decimales', 'alquileres', { v: 1, contrato: 'x', desde: HOY, monto: 1.5 }],
    ['un monto negativo', 'alquileres', { v: 1, contrato: 'x', desde: HOY, monto: -1 }],
    ['un campo de más', 'alquileres', { v: 1, contrato: 'x', desde: HOY, monto: 1, otro: 1 }],
    [
      'un ajuste de otro mes',
      'ajustes',
      { v: 1, fecha: HOY, mes: '2026-11', monto: 1, cuenta: 'Banco', nota: '', origen: 'manual' },
    ],
    ['un cambio en el historial', 'historial', { v: 1, filas: [] }],
    ['otra configuración', 'config', { v: 1 }],
  ]
  it.each(malos)('%s', async (_, lista, dato) => {
    await assertFails(setDoc(doc(comoDueno(), lista, 'malo'), { ...dato, op: 'op-1', opAntes: '' }))
  })

  it('nada se borra de verdad, y nada nuevo entra con otra versión', async () => {
    const db = comoDueno()
    const alquiler = { contrato: 'x', desde: HOY, monto: 1, op: 'op-1', opAntes: '' }
    await assertFails(setDoc(doc(db, 'alquileres', 'a'), { ...alquiler, v: 9 }))
    await assertFails(setDoc(doc(db, 'alquileres', 'a'), { ...alquiler, v: 1, opAntes: 'op-0' }))
    await assertSucceeds(setDoc(doc(db, 'alquileres', 'a'), { ...alquiler, v: 1 }))
    await assertFails(deleteDoc(doc(db, 'alquileres', 'a')))
  })

  it('una operación no se cambia ni se borra', async () => {
    const db = comoDueno()
    const op = { id: 'op-1', cuando: 1, mensaje: 'x', pasos: [{ en: 'ajustes', id: 'a' }] }
    await assertSucceeds(setDoc(doc(db, 'operaciones', 'op-1'), op))
    await assertFails(setDoc(doc(db, 'operaciones', 'op-1'), { ...op, mensaje: 'y' }))
    await assertFails(deleteDoc(doc(db, 'operaciones', 'op-1')))
  })
})
