import { fechaLarga, hoyEs } from '../src/dominio/fechas.ts'
import { guardar, type Leido, leerLista, pedidosPendientes } from './base.ts'
import { respaldar, restaurar as volverAlRespaldo } from './respaldo.ts'
import { abrirMesa, cargarPdf, revisarMail } from './revisar.ts'

/*
 * Lo que trabaja por detrás de Renty, en la cuenta de Google de Tomás. Cada minuto mira si la app pidió
 * algo; cada hora revisa el mail; una vez por día hace el respaldo.
 */

const HORA = 3_600_000
const DIA = 24 * HORA
const FUNCION = 'cadaMinuto'
/** De noche alcanza con mirar cada 5 minutos: Google da un rato limitado por día. */
const DESPIERTA = 7
const HORA_DEL_RESPALDO = 4
const INTENTOS = 3

const propiedades = () => PropertiesService.getScriptProperties()

/** ¿Pasó tanto desde la última vez? La anota antes de empezar: si falla, no reintenta cada minuto. */
function toca(que: string, cada: number): boolean {
  const ahora = Date.now()
  if (ahora - Number(propiedades().getProperty(que) ?? 0) < cada) return false
  propiedades().setProperty(que, String(ahora))
  return true
}

export function cadaMinuto(ahora = new Date()) {
  if (ahora.getHours() < DESPIERTA && ahora.getMinutes() % 5 !== 0) return
  const turno = LockService.getScriptLock()
  // La pasada anterior todavía no terminó.
  if (!turno.tryLock(0)) return
  try {
    for (const pedido of pedidosPendientes()) atender(pedido)
    // Si falla el mail, el respaldo se hace igual.
    if (toca('ultimoMail', HORA)) intentar(() => revisarMail(false))
    const hoy = hoyEs(ahora)
    const respaldado = propiedades().getProperty('diaDelRespaldo') === hoy
    if (!respaldado && ahora.getHours() >= HORA_DEL_RESPALDO && toca('ultimoRespaldo', HORA)) {
      respaldar(hoy)
      propiedades().setProperty('diaDelRespaldo', hoy)
      borrarPedidosViejos()
    }
  } catch (error) {
    // Se vuelve a probar solo. Si dura, la app muestra que hace rato no se revisa el mail.
    console.error(motivo(error))
  } finally {
    turno.releaseLock()
  }
}

const motivo = (error: unknown) => (error instanceof Error ? error.message : String(error))

function intentar(hacer: () => void) {
  try {
    hacer()
  } catch (error) {
    console.error(motivo(error))
  }
}

function atender({ id, dato }: Leido) {
  const { pdf, ...pedido } = dato as {
    tipo: string
    nombre?: string
    pdf?: string
    intentos?: number
  }
  const responder = (estado: 'hecho' | 'error', respuesta: string) =>
    guardar([{ en: 'pedidos', id, dato: { ...pedido, estado, respuesta }, si: 'cualquiera' }])
  const intentos = (pedido.intentos ?? 0) + 1
  try {
    // Si Google corta esta pasada por la mitad, la próxima sabe que ya se había probado.
    guardar([{ en: 'pedidos', id, dato: { ...dato, intentos }, si: 'cualquiera' }])
    if (pedido.tipo === 'pdf') {
      const archivo = Utilities.newBlob(
        Utilities.base64Decode(pdf ?? ''),
        'application/pdf',
        pedido.nombre ?? 'boleta.pdf',
      )
      responder('hecho', cargarPdf(archivo, abrirMesa()))
    } else if (pedido.tipo === 'buscar') {
      responder('hecho', revisarMail(true))
      propiedades().setProperty('ultimoMail', String(Date.now()))
    } else if (pedido.tipo === 'respaldo') responder('hecho', respaldar(hoyEs()))
    else responder('error', 'No sé hacer eso.')
  } catch (error) {
    console.error(motivo(error))
    if (intentos >= INTENTOS) responder('error', `No se pudo: ${motivo(error)}`)
  }
}

function borrarPedidosViejos() {
  const limite = Date.now() - 7 * DIA
  guardar(
    leerLista('pedidos')
      .filter(({ dato }) => Number(dato.creado) < limite && dato.estado !== 'pendiente')
      .map(({ id }) => ({ en: 'pedidos', id, dato: null, si: 'cualquiera' as const })),
  )
}

/** Lo deja andando solo. Se puede repetir: no duplica nada. */
export function instalar(): string {
  apagar()
  ScriptApp.newTrigger(FUNCION).timeBased().everyMinutes(1).create()
  return `Andando desde el ${fechaLarga(hoyEs())}.`
}

export function apagar(): string {
  for (const disparador of ScriptApp.getProjectTriggers()) {
    if (disparador.getHandlerFunction() === FUNCION) ScriptApp.deleteTrigger(disparador)
  }
  return 'Apagado.'
}

export const restaurar = () => volverAlRespaldo(hoyEs())
