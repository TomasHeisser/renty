import { type Fecha, hoyEs, type Mes, mesDe, sumarMeses } from '../dominio/fechas.ts'
import { pesos } from '../dominio/plata.ts'
import {
  type Boleta,
  type Contrato,
  type Datos,
  LOCALES,
  type Movimiento,
  type Ocupacion,
  type Regla,
} from '../dominio/tipos.ts'

/*
 * Datos inventados para las pruebas y para la demostración. Ningún nombre, monto ni teléfono es real.
 */

const contrato = (
  id: string,
  orden: number,
  unidad: string,
  inquilino: string,
  mas: Partial<Contrato> = {},
): Contrato => ({
  id,
  orden,
  unidad,
  inquilino,
  gestiona: unidad === LOCALES ? 'Inmobiliaria' : 'Tomás',
  entrada: '2025-03-01',
  indice: '',
  salida: '',
  telefono: '+54 9 3496 400000',
  ...mas,
})

const regla = (
  unidad: string,
  concepto: Regla['concepto'],
  valor: number,
  servicio: Regla['servicio'] = 'Gas',
  desde: Fecha = '2026-10-31',
): Regla => ({ id: `r-${unidad}-${concepto}`, desde, servicio, unidad, concepto, valor })

/** Las reglas de reparto de la casa: son las decididas, no un dato privado. */
export const REGLAS: Regla[] = [
  ...['Casa', 'Depto 1', 'Depto 2', 'Depto 3'].map((u) => regla(u, 'Parte del cargo fijo', 0.25)),
  regla('Casa', 'Puntos vacía', 1),
  regla('Casa', 'Puntos con 1 persona', 4),
  regla('Casa', 'Puntos por persona extra', 2),
  regla('Casa', 'Calefactor', 9),
  regla('Depto 1', 'Puntos vacía', 0),
  regla('Depto 1', 'Puntos con 1 persona', 1),
  regla('Depto 1', 'Puntos por persona extra', 0.5),
  regla('Depto 2', 'Puntos vacía', 0),
  regla('Depto 2', 'Puntos con 1 persona', 4),
  regla('Depto 2', 'Puntos por persona extra', 2),
  regla('Depto 3', 'Puntos vacía', 0),
  regla('Depto 3', 'Puntos con 1 persona', 3),
  regla('Depto 3', 'Puntos por persona extra', 2),
  ...['Depto 1', 'Depto 2', 'Depto 3'].map((u) =>
    regla(u, '% por depto ocupado', 0.2, 'Agua', '2026-01-01'),
  ),
]

export const CATEGORIAS: Datos['config']['categorias'] = [
  { nombre: 'Alquiler', tipo: 'Ingreso', uso: 'Alquileres de todas las unidades' },
  { nombre: 'Reintegro servicios', tipo: 'Ingreso', uso: 'Lo que pagan los inquilinos' },
  { nombre: 'Otros ingresos', tipo: 'Ingreso', uso: 'Ventas y devoluciones' },
  { nombre: 'Luz', tipo: 'Gasto', uso: 'La de la casa' },
  { nombre: 'Luz deptos', tipo: 'Gasto', uso: 'La reintegran los inquilinos' },
  { nombre: 'Gas', tipo: 'Gasto', uso: '' },
  { nombre: 'Agua', tipo: 'Gasto', uso: '' },
  { nombre: 'Internet', tipo: 'Gasto', uso: '' },
  { nombre: 'Tasa urbana', tipo: 'Gasto', uso: 'Municipal, mes a mes' },
  { nombre: 'API', tipo: 'Gasto', uso: 'Inmobiliario provincial' },
  { nombre: 'Mantenimiento', tipo: 'Gasto', uso: 'Arreglos y materiales' },
  { nombre: 'Auto', tipo: 'Gasto', uso: 'Nafta, service y patente', unidad: 'General' },
  { nombre: 'Seguro', tipo: 'Gasto', uso: 'Auto y moto', unidad: 'General' },
  { nombre: 'Legales', tipo: 'Gasto', uso: '', unidad: 'General' },
  { nombre: 'Familia', tipo: 'Gasto', uso: '', unidad: 'General' },
  { nombre: 'Alquiler propio', tipo: 'Gasto', uso: '', unidad: 'General' },
  { nombre: 'Otros gastos', tipo: 'Gasto', uso: '' },
]

const NOMBRES = {
  kiosco: 'Marta Ríos',
  uno: 'Pablo Sosa',
  dos: 'Lucía Vera',
}

export function vacio(fechaInicial: Fecha = '2026-11-23'): Datos {
  return {
    movimientos: [],
    boletas: [],
    contratos: [],
    alquileres: [],
    ocupacion: [],
    reglas: REGLAS,
    cierres: [],
    ajustes: [],
    seguros: [],
    historial: [],
    config: {
      id: 'general',
      bancoInicial: pesos(2_000_000),
      efectivoInicial: 0,
      fechaInicial,
      redondeo: pesos(1000),
      unidades: [
        { nombre: 'Casa', descripcion: 'La casa', epe: '5000001' },
        { nombre: 'Depto 1', descripcion: 'Planta baja', epe: '5000002' },
        { nombre: 'Depto 2', descripcion: 'Primer piso', epe: '5000003' },
        { nombre: 'Depto 3', descripcion: 'Segundo piso', epe: '5000004' },
        { nombre: 'Kiosco', descripcion: 'La esquina', epe: '5000005' },
        { nombre: 'Locales', descripcion: 'Dos locales y un depto', epe: '' },
        { nombre: 'General', descripcion: 'Lo que no es de una unidad', epe: '' },
      ],
      categorias: CATEGORIAS,
      cuentas: { gas: '1234', agua: '00111111', internet: '0099999999' },
    },
  }
}

const boleta = (id: string, mas: Partial<Boleta>): Boleta => ({
  id,
  estado: 'cargada',
  servicio: 'Luz',
  proveedor: 'EPE',
  medidorDe: 'Casa',
  cuota: '1 de 2',
  desde: '2026-08-27',
  hasta: '2026-10-26',
  consumo: 200,
  vto1: '2026-12-09',
  monto1: 0,
  vto2: '',
  monto2: 0,
  fijo: 0,
  link: '',
  grupo: id,
  recibida: '2026-11-14',
  notas: '',
  ...mas,
})

/** Un mes parecido a uno de verdad: cobrado, pendiente, atrasado, partido y con boletas. */
export function ejemplo(hoy: Fecha = hoyEs()): Datos {
  const mes = mesDe(hoy)
  const anterior = sumarMeses(mes, -1)
  const siguiente = sumarMeses(mes, 1)
  const base = vacio(`${anterior}-20`)
  let n = 0
  const mov = (periodo: Mes, dia: number, mas: Partial<Movimiento>): Movimiento => {
    n += 1
    return {
      id: `M${String(n).padStart(4, '0')}`,
      orden: n,
      fecha: `${periodo}-${String(dia).padStart(2, '0')}`,
      periodo,
      unidad: 'Casa',
      persona: '',
      categoria: 'Otros gastos',
      concepto: 'Gasto',
      tipo: 'Gasto',
      monto: 0,
      estado: 'Pendiente',
      cuenta: '',
      notas: '',
      parteDe: '',
      ...mas,
    }
  }
  const alquiler = (periodo: Mes, c: Contrato, monto: number, mas: Partial<Movimiento> = {}) =>
    mov(periodo, 10, {
      unidad: c.unidad,
      persona: c.gestiona === 'Inmobiliaria' ? 'Inmobiliaria' : c.inquilino,
      categoria: 'Alquiler',
      concepto: `Alquiler ${nombre(periodo)}${c.gestiona === 'Inmobiliaria' ? ` · ${c.inquilino} (neto)` : ''}`,
      tipo: 'Ingreso',
      monto: pesos(monto),
      vinculo: { de: 'contrato', id: c.id },
      ...mas,
    })
  const contratos = [
    contrato('c-kiosco', 1, 'Kiosco', NOMBRES.kiosco, { indice: 'ICL' }),
    contrato('c-uno', 2, 'Depto 1', NOMBRES.uno, { indice: 'ICL', entrada: '2026-07-01' }),
    contrato('c-dos', 3, 'Depto 2', NOMBRES.dos, { salida: `${sumarMeses(mes, -2)}-28` }),
    contrato('c-local', 4, 'Locales', 'Rotisería', { salida: `${sumarMeses(mes, 11)}-20` }),
    contrato('c-pan', 5, 'Locales', 'Panadería', { salida: `${sumarMeses(mes, 2)}-28` }),
  ]
  const [kiosco, uno, , local, pan] = contratos as [
    Contrato,
    Contrato,
    Contrato,
    Contrato,
    Contrato,
  ]
  const ocupacion: Ocupacion[] = (
    [
      ['Casa', '2026-01-01', 0],
      ['Casa', '2026-12-01', 1],
      ['Depto 1', '2026-07-01', 1],
      ['Depto 2', '2026-01-01', 1],
      ['Depto 2', '2026-11-01', 0],
      ['Depto 3', '2026-01-01', 0],
    ] as const
  ).map(([unidad, desde, personas], i) => ({
    id: `o${i}`,
    desde,
    unidad,
    personas,
    calefactor: false,
    notas: '',
  }))
  const luzUno = boleta('b-luz1', {
    medidorDe: 'Depto 1',
    vto1: `${mes}-09`,
    monto1: pesos(31_200),
    vto2: `${mes}-20`,
    monto2: pesos(31_400),
    reparto: {
      gasto: pesos(32_000),
      cobrar: { 'Depto 1': pesos(32_000) },
      casa: 0,
      metodo: 'porcentaje',
    },
  })
  const luzCasa = boleta('b-luzc', {
    vto1: `${mes}-09`,
    monto1: pesos(42_300),
    reparto: { gasto: pesos(43_000), cobrar: {}, casa: pesos(43_000), metodo: 'porcentaje' },
  })
  const agua = (cuota: number, vence: Mes) =>
    boleta(`b-agua${cuota}`, {
      estado: 'porRevisar',
      servicio: 'Agua',
      proveedor: 'ASSA',
      cuota: `${cuota} de 2`,
      desde: '2026-11-01',
      hasta: '2026-12-31',
      consumo: null,
      vto1: `${vence}-14`,
      monto1: pesos(148_200),
      vto2: `${vence}-28`,
      monto2: pesos(152_900),
      grupo: 'mail-agua',
    })
  return {
    ...base,
    contratos,
    alquileres: [
      ['c-kiosco', '2026-07-01', 480_000],
      ['c-kiosco', '2026-11-01', 520_000],
      ['c-uno', '2026-07-01', 260_000],
      ['c-uno', '2026-11-01', 285_000],
      ['c-dos', '2025-06-01', 240_000],
      ['c-local', '2025-11-21', 510_000],
      ['c-pan', '2025-03-01', 320_000],
    ].map(([c, desde, monto], i) => ({
      id: `q${i}`,
      contrato: String(c),
      desde: String(desde),
      monto: pesos(Number(monto)),
    })),
    ocupacion,
    cierres: [
      { id: anterior, real: { banco: pesos(2_000_000), efectivo: 0 } },
      {
        id: mes,
        control: {
          fecha: hoy,
          banco: pesos(2_010_000),
          efectivo: pesos(498_000),
          esperado: { banco: pesos(2_020_000), efectivo: pesos(498_000) },
        },
      },
    ],
    seguros: [
      {
        id: 's1',
        concepto: 'Seguro del auto',
        proveedor: 'Seguros Ejemplo',
        desde: `${sumarMeses(mes, -3)}-25`,
        hasta: `${sumarMeses(mes, 3)}-25`,
        monto: pesos(180_000),
        notas: '',
      },
    ],
    historial: [3, 4].map((atras) => ({
      id: sumarMeses(mes, -atras),
      filas: [
        {
          tipo: 'Ingreso',
          categoria: 'Alquiler',
          monto: pesos(1_500_000),
          detalle: 'kiosco · deptos',
        },
        { tipo: 'Gasto', categoria: 'Gas', monto: pesos(74_000), detalle: 'gas casa' },
        {
          tipo: 'Gasto',
          categoria: 'Mantenimiento',
          monto: pesos(90_000),
          detalle: 'pintura · canilla',
        },
        {
          tipo: 'Gasto',
          categoria: 'Alquiler propio',
          monto: pesos(400_000),
          detalle: 'alquiler propio',
        },
      ],
    })),
    boletas: [luzUno, luzCasa, agua(1, mes), agua(2, siguiente)],
    movimientos: [
      mov(anterior, 10, {
        unidad: 'Depto 1',
        persona: NOMBRES.uno,
        categoria: 'Reintegro servicios',
        concepto: `Gas ${nombre(anterior)} (liq. 2)`,
        tipo: 'Ingreso',
        monto: pesos(24_500),
      }),
      alquiler(mes, kiosco, 520_000, { estado: 'Cobrado', cuenta: 'Efectivo', fecha: `${mes}-05` }),
      alquiler(mes, uno, 200_000, {
        estado: 'Cobrado',
        cuenta: 'Banco',
        fecha: `${mes}-06`,
        parteDe: 'M0003',
      }),
      alquiler(mes, uno, 85_000, {
        concepto: `Alquiler ${nombre(mes)} (saldo)`,
        parteDe: 'M0003',
      }),
      alquiler(mes, local, 510_000),
      alquiler(mes, pan, 320_000),
      mov(mes, 10, {
        unidad: 'Depto 1',
        persona: NOMBRES.uno,
        categoria: 'Reintegro servicios',
        concepto: `Luz ${nombre(mes)} (cons. 27/08–26/10, cuota 1)`,
        tipo: 'Ingreso',
        monto: pesos(32_000),
        vinculo: { de: 'boleta', id: 'b-luz1', parte: 'Depto 1' },
      }),
      mov(mes, 9, {
        unidad: 'Depto 1',
        persona: 'EPE',
        categoria: 'Luz deptos',
        concepto: 'Luz depto 1 (cuota 1)',
        monto: pesos(32_000),
        vinculo: { de: 'boleta', id: 'b-luz1', parte: 'gasto' },
      }),
      mov(mes, 9, {
        persona: 'EPE',
        categoria: 'Luz',
        concepto: 'Luz casa (cuota 1)',
        monto: pesos(43_000),
        estado: 'Pagado',
        cuenta: 'Banco',
        vencia: `${mes}-09`,
        vinculo: { de: 'boleta', id: 'b-luzc', parte: 'gasto' },
      }),
      mov(mes, 10, { categoria: 'Tasa urbana', concepto: 'Tasa urbana', monto: pesos(38_000) }),
      mov(mes, 1, {
        unidad: 'General',
        categoria: 'Alquiler propio',
        concepto: `Alquiler propio ${nombre(mes)}`,
        monto: pesos(400_000),
        estado: 'Pagado',
        cuenta: 'Banco',
      }),
      mov(mes, 4, {
        unidad: 'General',
        categoria: 'Auto',
        concepto: 'Nafta',
        monto: pesos(22_000),
        estado: 'Pagado',
        cuenta: 'Efectivo',
      }),
      mov(mes, 7, {
        categoria: 'Mantenimiento',
        concepto: 'Plomero, canilla del patio',
        monto: pesos(65_000),
        estado: 'Pagado',
        cuenta: 'Banco',
      }),
      mov(mes, 10, {
        unidad: 'Kiosco',
        persona: NOMBRES.kiosco,
        concepto: 'Vuelto del mes pasado',
        monto: pesos(1_000),
      }),
      alquiler(siguiente, kiosco, 520_000),
      alquiler(siguiente, uno, 285_000),
    ],
  }
}

const nombre = (mes: Mes) =>
  new Intl.DateTimeFormat('es-AR', { month: 'long', timeZone: 'UTC' }).format(
    Date.parse(`${mes}-01T00:00:00Z`),
  )
