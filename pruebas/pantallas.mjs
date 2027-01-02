/*
 * Usa la app como una persona, en iPhone y Mac simulados (WebKit, el motor de Safari), con los datos
 * inventados de la demostración. Antes: npm run demo. Después: npm run test:pantallas
 */

import assert from 'node:assert/strict'
import { availableParallelism } from 'node:os'
import { devices, webkit } from 'playwright'

const base = 'http://localhost:5199',
  Q = 'hoy=2026-12-20'
const b = await webkit.launch()
const casos = []
const caso = (n, f) => casos.push([n, f])
const datos = (p) => p.evaluate(() => window.rentyDemo.leer().datos)
const foto = (d) =>
  JSON.stringify(d.movimientos.map(({ v, ...m }) => m).sort((a, z) => a.id.localeCompare(z.id)))
async function abrir(modo, ruta, { quieto = false } = {}) {
  const ctx = await b.newContext({
    ...(modo === 'mac' ? { viewport: { width: 1440, height: 900 } } : devices['iPhone 13']),
    locale: 'es-AR',
    reducedMotion: quieto ? 'reduce' : 'no-preference',
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => console.log('ERROR', ruta, e.message))
  p.on(
    'console',
    (m) => m.type() === 'error' && console.log('CONSOLA', ruta, m.text().slice(0, 200)),
  )
  await p.goto(`${base}${ruta}${ruta.includes('?') ? '&' : '?'}${Q}`)
  await p.waitForSelector('main')
  return p
}
const boton = (p, n) => p.getByRole('button', { name: n })
for (const modo of ['iphone', 'mac']) {
  caso(`${modo}: con movimiento reducido no se mueve nada`, async () => {
    const p = await abrir(modo, '/cierre', { quieto: true })
    await p.evaluate(() => {
      window.movido = []
      document.addEventListener('transitionrun', ({ propertyName, target }) => {
        if (propertyName === 'transform') window.movido.push(target.className || target.tagName)
      })
    })
    await p.getByLabel('Banco').fill('1690000')
    await p.getByLabel('Efectivo').fill('498000')
    await p.getByText('Cerrarlo antes de que termine').click()
    await boton(p, 'Cerrar diciembre y preparar enero').click()
    await p.getByRole('dialog').getByRole('button', { name: 'Cerrar diciembre' }).click()
    await p.getByText('Reabrir diciembre').waitFor()
    await boton(p, 'Cerrar aviso').click()
    await p.waitForTimeout(250)
    assert.deepEqual(await p.evaluate(() => window.movido), [])
  })
  caso(`${modo}: gasto nuevo desde Movimientos, vuelve y se deshace`, async () => {
    const p = await abrir(modo, '/movimientos')
    const antes = foto(await datos(p))
    await p
      .getByRole('link', { name: /Gasto nuevo|Cargar/ })
      .first()
      .click()
    await p.getByLabel('Monto').fill('12500')
    await boton(p, 'Nafta').click()
    await boton(p, 'Guardar gasto').click()
    await p.waitForURL('**/movimientos*')
    const d = await datos(p)
    const n = d.movimientos.at(-1)
    assert.deepEqual(
      [n.monto, n.categoria, n.unidad, n.cuenta, n.estado, n.fecha],
      [1250000, 'Auto', 'General', 'Banco', 'Pagado', '2026-12-20'],
    )
    await boton(p, 'Deshacer').first().click()
    await p.waitForTimeout(100)
    assert.equal(foto(await datos(p)), antes)
  })
  caso(`${modo}: cobro parcial, recibo y deuda`, async () => {
    const p = await abrir(modo, '/cobrar/Pablo%20Sosa')
    await p.getByText('Poner un monto').click()
    await p.getByLabel('Efectivo').fill('100000')
    await boton(p, /Cobrar \$100\.000/).click()
    await p.getByRole('heading', { name: 'Cobraste $100.000' }).waitFor()
    assert.match(await p.getByLabel('Texto del recibo').inputValue(), /Recibí \$100\.000 el 20\/12/)
    assert.match(await p.getByLabel('Texto del recibo').inputValue(), /Queda pendiente: \$41\.500/)
  })
  caso(`${modo}: compensar sin que entre plata`, async () => {
    const p = await abrir(modo, '/cobrar/Marta%20R%C3%ADos')
    await p.getByText('Poner un monto').click()
    await p.getByLabel('Vuelto del mes pasado').click()
    await boton(p, /Compensar \$1\.000/).click()
    await p.getByRole('heading', { name: 'Compensaste $1.000' }).waitFor()
    const suyos = (await datos(p)).movimientos.filter((m) => m.persona === 'Marta Ríos')
    assert.equal(suyos.find((m) => m.concepto.startsWith('Vuelto')).estado, 'Pagado')
    assert.ok(suyos.some((m) => m.estado === 'Cobrado' && m.monto === 100000))
  })
  caso(`${modo}: una fecha de antes del saldo inicial avisa`, async () => {
    const p = await abrir(modo, '/cargar')
    await p.getByLabel('Fecha').fill('2026-01-15')
    await p.getByText(/no cambia el saldo/).waitFor()
  })
  caso(`${modo}: sobrante pide ajuste`, async () => {
    const p = await abrir(modo, '/cobrar/Pablo%20Sosa')
    await p.getByLabel('Banco').fill('150000')
    await p.getByLabel('Efectivo').fill('0')
    await p.getByText('Mandar $8.500 a ajuste').click()
    await boton(p, /Cobrar \$150\.000/).click()
    await p.getByRole('heading', { name: 'Cobraste $150.000' }).waitFor()
    assert.equal((await datos(p)).ajustes.at(-1).monto, 850000)
  })
  caso(`${modo}: pagar las vencidas con otro monto`, async () => {
    const p = await abrir(modo, '/pagar')
    await p.getByText('Tildar todas').click()
    await p.getByText('Pagué otro monto').click()
    await p.getByLabel('Tasa urbana').last().fill('40000')
    await boton(p, 'Marcar como pagado').click()
    await p
      .getByText('No falta pagar nada')
      .waitFor({ timeout: 1500 })
      .catch(() => {})
    const m = (await datos(p)).movimientos.find((x) => x.concepto === 'Tasa urbana')
    assert.deepEqual([m.estado, m.monto], ['Pagado', 4000000])
  })
  caso(`${modo}: editor cambia estado y Atrás avisa lo que quedó`, async () => {
    const p = await abrir(modo, '/movimientos')
    await p.locator('a[href^="/movimientos/"]').first().click()
    await p.getByLabel('Notas').fill('prueba')
    await p.goBack()
    await p.getByText(/Quedó sin guardar/).waitFor()
    await boton(p, 'Seguir').click()
    assert.equal(await p.getByLabel('Notas').inputValue(), 'prueba')
    await p.locator('label', { hasText: /^Cobrado$/ }).click()
    await boton(p, 'Guardar cambios').click()
    await p.waitForTimeout(300)
    assert.ok(
      (await datos(p)).movimientos.some((m) => m.notas === 'prueba' && m.estado === 'Cobrado'),
    )
  })
  caso(`${modo}: aceptar boleta y corregirla`, async () => {
    const p = await abrir(modo, '/boletas')
    await p.locator('a[href^="/boletas/"]').first().click()
    await boton(p, 'Aceptar y cargar').click()
    await p.waitForTimeout(400)
    const d = await datos(p)
    const bs = d.boletas.filter((x) => x.servicio === 'Agua')
    assert.ok(bs.every((x) => x.estado === 'cargada'))
    const id = bs[0].id
    await p.locator(`a[href="/boletas/${id}"]`).first().click()
    await p.getByRole('link', { name: 'Corregir' }).click()
    await p.getByLabel('Monto').first().fill('160000')
    await p.getByLabel('Monto').nth(1).fill('165000')
    await boton(p, 'Guardar').click()
    await p.waitForTimeout(400)
    const g = (await datos(p)).movimientos.find(
      (m) => m.vinculo?.id === id && m.vinculo.parte === 'gasto',
    )
    assert.equal(g.monto, 16500000)
  })
  caso(`${modo}: controlar saldos, minimizar y guardar`, async () => {
    const p = await abrir(modo, '/')
    await boton(p, 'Controlar saldos').click()
    await p.getByRole('dialog').getByLabel('Efectivo').fill('400000')
    await p.keyboard.press('Escape')
    await boton(p, /Controlar saldos · /).click()
    assert.equal(await p.getByRole('dialog').getByLabel('Efectivo').inputValue(), '400.000')
    await boton(p, 'Guardar control').click()
    await p.waitForTimeout(300)
    assert.equal(await p.getByRole('dialog').count(), 0)
    assert.equal(
      (await datos(p)).cierres.find((c) => c.id === '2026-12').control.efectivo,
      40000000,
    )
  })
  caso(`${modo}: cerrar, y reabrir`, async () => {
    const p = await abrir(modo, '/cierre')
    await p.getByLabel('Banco').fill('1690000')
    await p.getByLabel('Efectivo').fill('498000')
    await p.getByText('Cerrarlo antes de que termine').click()
    await boton(p, 'Cerrar diciembre y preparar enero').click()
    await p.getByRole('dialog').getByRole('button', { name: 'Cerrar diciembre' }).click()
    await p.getByText('Reabrir diciembre').waitFor()
    let d = await datos(p)
    assert.equal(d.ajustes.find((a) => a.origen === 'cierre').monto, -200000)
    await p.getByText('Reabrir diciembre').click()
    await p.getByRole('dialog').getByRole('button', { name: 'Reabrir' }).click()
    await boton(p, /Cerrar diciembre/).waitFor()
    d = await datos(p)
    assert.equal(d.ajustes.length, 0)
  })
  caso(`${modo}: alta, renovar, baja y buscar`, async () => {
    const p = await abrir(modo, '/contratos/nuevo?unidad=Depto%202')
    await p.getByLabel('Nombre').fill('Juana Paz')
    await p.getByLabel('Por mes').fill('300000')
    await p.getByText('Medio mes').click()
    await boton(p, 'Seguir').click()
    await boton(p, 'Confirmar').click()
    await p.waitForURL('**/contratos*')
    let d = await datos(p)
    assert.equal(d.movimientos.find((m) => m.persona === 'Juana Paz').monto, 15000000)
    await p
      .locator(`a[href="/contratos/${d.contratos.find((c) => c.inquilino === 'Juana Paz').id}"]`)
      .click()
    await p.getByRole('link', { name: 'Se va' }).click()
    await p.getByLabel('Último día').fill('2027-02-15')
    await boton(p, 'Seguir').click()
    await boton(p, 'Confirmar').click()
    await p.getByText('Postergar la salida').waitFor()
    d = await datos(p)
    assert.equal(d.contratos.find((c) => c.inquilino === 'Juana Paz').salida, '2027-02-15')
    await p.goto(`${base}/movimientos?q=520.000&${Q}`)
    await p.getByText(/resultado/).waitFor()
  })
}
caso('mac: descargar el Excel', async () => {
  const p = await abrir('mac', '/configuracion')
  const [archivo] = await Promise.all([
    p.waitForEvent('download'),
    boton(p, /Descargar Excel/).click(),
  ])
  // En Linux, el navegador cambia el espacio por un guion bajo.
  assert.match(archivo.suggestedFilename(), /^Renty[ _]2026-12-20\.xlsx$/)
})
caso('iphone: el Excel se comparte', async () => {
  const p = await abrir('iphone', '/configuracion')
  await p.evaluate(() => {
    navigator.canShare = () => true
    navigator.share = async ({ files }) => {
      document.title = `${files[0].name}, ${files[0].size > 10_000}`
    }
  })
  await boton(p, /Descargar Excel/).click()
  await p.waitForFunction(() => document.title === 'Renty 2026-12-20.xlsx, true')
})
// Con más páginas que procesadores, el motor deja de dibujar por segundos y los botones nunca quedan
// quietos para tocarlos: fallaba sin que la app tuviera nada. Una página cada dos procesadores.
const JUNTAS = Math.min(4, Math.max(1, Math.floor(availableParallelism() / 2)))
let mal = 0
await Promise.all(
  Array.from({ length: JUNTAS }, async () => {
    while (casos.length) {
      const [n, f] = casos.shift()
      try {
        await f()
        console.log('✓', n)
      } catch (e) {
        mal++
        console.log('✗', n, '\n  ', e.message.split('\n').slice(0, 6).join('\n   '))
      }
    }
  }),
)
console.log(mal ? `FALLARON ${mal}` : 'TODO OK')
await b.close()
process.exit(mal ? 1 : 0)
