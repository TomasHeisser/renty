// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it } from 'vitest'
import { armarOperacion, enMemoria } from '../src/almacen/almacen.ts'
import { ConAlmacen } from '../src/almacen/contexto.tsx'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { Avisador } from '../src/comun/Avisador.tsx'
import { cerrarAviso } from '../src/comun/avisos.ts'
import { ponerHoy } from '../src/comun/dia.ts'
import { dejarParaRecargar, olvidarTodo, recordadoEn, recuperar } from '../src/comun/recordar.ts'
import { porPagar } from '../src/dominio/inicio.ts'
import { EditarMovimiento } from '../src/movimientos/EditarMovimiento.tsx'
import { CobrarA } from '../src/plata/Cobrar.tsx'
import { Pagar } from '../src/plata/Pagar.tsx'
import { HOY } from './ayuda.ts'

afterEach(async () => {
  cleanup()
  // Al salir de una pantalla, lo escrito se recuerda un instante después.
  await new Promise((listo) => setTimeout(listo, 10))
  act(cerrarAviso)
  olvidarTodo()
  sessionStorage.clear()
})

function abrir(ruta: string) {
  ponerHoy(HOY)
  const almacen = enMemoria(ejemplo(HOY))
  render(
    <ConAlmacen almacen={almacen}>
      <MemoryRouter initialEntries={[ruta]}>
        <Avisador />
        <Link to="/otra">Irse</Link>
        <Routes>
          <Route path="/cobrar/:persona" element={<CobrarA />} />
          <Route path="/pagar" element={<Pagar />} />
          <Route path="/movimientos/:id" element={<EditarMovimiento />} />
          <Route path="*" element={<p>Otra pantalla</p>} />
        </Routes>
      </MemoryRouter>
    </ConAlmacen>,
  )
  return almacen
}
const irse = () => userEvent.click(screen.getByText('Irse'))
const seguir = async () => userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
const campo = (nombre: string) => screen.getByLabelText(nombre) as HTMLInputElement

it('un cobro a medio escribir queda como estaba', async () => {
  const deudor = ejemplo(HOY).movimientos.find(
    (m) => m.tipo === 'Ingreso' && m.estado === 'Pendiente',
  )
  abrir(`/cobrar/${encodeURIComponent(deudor?.persona ?? '')}`)
  await userEvent.clear(campo('Banco'))
  await userEvent.type(campo('Banco'), '12345')
  await irse()
  await seguir()
  expect(campo('Banco').value).toBe('12.345')
})

it('mirar un cobro sin escribir nada no deja nada pendiente', async () => {
  const deudor = ejemplo(HOY).movimientos.find(
    (m) => m.tipo === 'Ingreso' && m.estado === 'Pendiente',
  )
  abrir(`/cobrar/${encodeURIComponent(deudor?.persona ?? '')}`)
  await userEvent.click(screen.getByText('Poner un monto'))
  await irse()
  await act(() => new Promise((listo) => setTimeout(listo, 10)))
  expect(screen.queryByText(/Quedó sin guardar/)).toBeNull()
})

it('en Pagar queda lo elegido y con qué se pagó; después de pagar no queda nada', async () => {
  abrir('/pagar')
  await userEvent.click(screen.getAllByRole('checkbox')[0] as HTMLElement)
  await userEvent.click(screen.getByText('Efectivo'))
  await irse()
  await seguir()
  expect((screen.getAllByRole('checkbox')[0] as HTMLInputElement).checked).toBe(true)
  expect((screen.getByRole('radio', { name: 'Efectivo' }) as HTMLInputElement).checked).toBe(true)
  await userEvent.click(screen.getByRole('button', { name: 'Marcar como pagado' }))
  await irse()
  await act(() => new Promise((listo) => setTimeout(listo, 10)))
  expect(screen.queryByText(/Quedó sin guardar/)).toBeNull()
})

it('si el movimiento cambia desde otro dispositivo, lo escrito sigue ahí', async () => {
  const m = porPagar(ejemplo(HOY), '2030-01')[0]
  if (!m) throw new Error('El ejemplo no tiene nada por pagar')
  const almacen = abrir(`/movimientos/${m.id}`)
  const notas = campo('Notas')
  await userEvent.type(notas, 'Lo que estaba escribiendo')
  await act(async () => {
    const datos = almacen.leer().datos
    if (!datos) return
    const cambio = { en: 'movimientos', id: m.id, dato: { ...m, unidad: 'Depto 1' } } as const
    await almacen.escribir(armarOperacion(datos, [cambio], 'Otro dispositivo'))
  })
  expect(campo('Notas').value).toContain('Lo que estaba escribiendo')
})

it('al actualizar Renty, lo que se está escribiendo vuelve', async () => {
  abrir('/pagar')
  await userEvent.click(screen.getAllByRole('checkbox')[0] as HTMLElement)
  dejarParaRecargar()
  olvidarTodo()
  recuperar()
  const borrador = recordadoEn<{ valores: { tildados: string[] } }>('pagar')
  expect(borrador?.valores.tildados).toHaveLength(1)
})
