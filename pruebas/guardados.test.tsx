// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type Almacen, enMemoria } from '../src/almacen/almacen.ts'
import { ConAlmacen, useGuardar } from '../src/almacen/contexto.tsx'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { Avisador } from '../src/comun/Avisador.tsx'
import { avisar, cerrarAviso } from '../src/comun/avisos.ts'
import { Confirmar } from '../src/comun/Confirmar.tsx'
import { SiFalla } from '../src/comun/SiFalla.tsx'
import type { Datos, Plan } from '../src/dominio/tipos.ts'
import { HOY } from './ayuda.ts'

// jsdom no sabe abrir un diálogo.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}
beforeEach(() => act(cerrarAviso))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const Rota = () => {
  throw new Error('rota')
}

/** Un cambio cualquiera, con el nombre que se le muestra a Tomás. */
const cambio =
  (mensaje: string) =>
  (d: Datos): Plan => {
    const m = d.movimientos[0]
    if (!m) throw new Error('El ejemplo no tiene movimientos')
    return { mensaje, cambios: [{ en: 'movimientos', id: m.id, dato: { ...m, notas: mensaje } }] }
  }
const conEnvio = (escribir: Almacen['escribir']) => {
  const almacen = { ...enMemoria(ejemplo(HOY)), escribir }
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ConAlmacen almacen={almacen}>
      <Avisador />
      {children}
    </ConAlmacen>
  )
  return renderHook(() => useGuardar(), { wrapper }).result.current
}
const rechazo = () => Promise.reject(Object.assign(new Error('no'), { code: 'permission-denied' }))

it('si el servidor rechaza algo ya anotado, dice qué fue, y otro guardado no lo tapa', async () => {
  let rechazar = true
  const { guardar } = conEnvio(() => (rechazar ? rechazo() : Promise.resolve()))
  await act(async () => void guardar(cambio('Cobrado a Ana')))
  await act(async () => void guardar(cambio('Pagada la luz')))
  rechazar = false
  await act(async () => void guardar(cambio('Gasto anotado')))
  expect(screen.getByText(/No se guardó: Cobrado a Ana/).textContent).toMatch(/Pagada la luz/)
  expect(screen.getByText('Gasto anotado')).toBeTruthy()
})

it('si se corta la señal al confirmar, no queda esperando: avisa que se guarda después', async () => {
  vi.useFakeTimers()
  let rechazar = (_: Error) => {}
  const { guardarConConexion } = conEnvio(
    () =>
      new Promise((_, no) => {
        rechazar = no
      }),
  )
  const plan = vi.fn()
  await act(async () => {
    guardarConConexion(cambio('Diciembre cerrado')).then(plan)
    await vi.advanceTimersByTimeAsync(15_000)
  })
  expect(plan).toHaveBeenCalledWith(expect.objectContaining({ mensaje: 'Diciembre cerrado' }))
  expect(screen.getByText(/Diciembre cerrado.*se envía solo cuando vuelva/)).toBeTruthy()
  // Y si al volver la señal no se acepta, se dice.
  await act(async () => rechazar(Object.assign(new Error('no'), { code: 'permission-denied' })))
  expect(screen.getByText(/No se guardó: Diciembre cerrado/)).toBeTruthy()
})

it('en una confirmación, el problema se ve ahí adentro', async () => {
  render(
    <>
      <Avisador />
      <Confirmar
        titulo="¿Cerrar?"
        accion="Cerrar"
        alCerrar={() => {}}
        alConfirmar={async () => {
          avisar({ texto: 'Los datos cambiaron recién.', esError: true })
          return false
        }}
      />
    </>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
  expect(screen.getByRole('dialog').textContent).toContain('Los datos cambiaron recién.')
})

it('si una pantalla se rompe, no queda todo en blanco', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <SiFalla>
      <Rota />
    </SiFalla>,
  )
  expect(screen.getByRole('heading').textContent).toBe('Algo falló')
  expect(screen.getByRole('link', { name: 'Volver al inicio' }).getAttribute('href')).toBe('/')
})
