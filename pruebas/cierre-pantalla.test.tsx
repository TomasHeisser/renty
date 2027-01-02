// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'
import { enMemoria } from '../src/almacen/almacen.ts'
import { ConAlmacen } from '../src/almacen/contexto.tsx'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { CerrarMes } from '../src/cierre/CerrarMes.tsx'
import { ponerHoy } from '../src/comun/dia.ts'
import { cargar } from '../src/dominio/cobros.ts'
import { mesDeCaja } from '../src/dominio/cuentas.ts'
import { pesos, plataEnCampo } from '../src/dominio/plata.ts'
import type { Datos } from '../src/dominio/tipos.ts'
import { HOY, hacer } from './ayuda.ts'

afterEach(cleanup)
// jsdom no sabe abrir un diálogo.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}
const abrir = (datos: Datos, hoy: string) => {
  ponerHoy(hoy)
  render(
    <ConAlmacen almacen={enMemoria(datos)}>
      <MemoryRouter initialEntries={['/cierre']}>
        <CerrarMes />
      </MemoryRouter>
    </ConAlmacen>,
  )
}

it('al cerrar en enero muestra lo que había al terminar diciembre', async () => {
  let d = ejemplo(HOY)
  const ingreso = { tipo: 'Ingreso', concepto: 'Reintegro', categoria: 'Otros ingresos' } as const
  const donde = { unidad: 'General', cuenta: 'Banco', fecha: '2027-01-03' } as const
  d = hacer(d, cargar(d, { ...ingreso, ...donde, monto: pesos(500_000) }))
  const hay = mesDeCaja(d, '2027-01').esperado
  abrir(d, '2027-01-05')
  await userEvent.type(screen.getByLabelText('Banco'), plataEnCampo(hay.banco))
  await userEvent.type(screen.getByLabelText('Efectivo'), plataEnCampo(hay.efectivo))
  expect(screen.getByText('Lo que hay hoy de verdad')).toBeTruthy()
  expect(screen.getByText('Sin lo que se movió después: +$500.000')).toBeTruthy()
  expect(screen.getByText('Coincide')).toBeTruthy()
})

it('el botón no parece listo si falta algo, y al tocarlo lleva a lo que falta', async () => {
  abrir(ejemplo(HOY), HOY)
  const boton = screen.getByRole('button', { name: /^Cerrar diciembre/ })
  expect(boton.getAttribute('aria-disabled')).toBe('true')
  const enfocado = (campo: HTMLElement) => waitFor(() => expect(document.activeElement).toBe(campo))
  await userEvent.click(boton)
  await enfocado(screen.getByLabelText('Banco'))
  await userEvent.type(screen.getByLabelText('Banco'), '1000')
  await userEvent.type(screen.getByLabelText('Efectivo'), '0')
  await userEvent.click(boton)
  const casilla = screen.getByLabelText(/^Cerrarlo antes de que termine/)
  await enfocado(casilla)
  await userEvent.click(casilla)
  expect(boton.hasAttribute('aria-disabled')).toBe(false)
})

it('dice qué boletas del mes quedan por revisar, porque después de cerrar no se pueden aceptar', async () => {
  const d = ejemplo(HOY)
  const boletas = d.boletas.map((b) =>
    b.id === 'b-agua1'
      ? { ...b, vto1: '2026-12-28' as const }
      : { ...b, estado: 'cargada' as const },
  )
  abrir({ ...d, boletas }, HOY)
  expect(screen.getByText('Boletas por revisar')).toBeTruthy()
  await userEvent.type(screen.getByLabelText('Banco'), '1000')
  await userEvent.type(screen.getByLabelText('Efectivo'), '0')
  await userEvent.click(screen.getByLabelText(/^Cerrarlo antes de que termine/))
  await userEvent.click(screen.getByRole('button', { name: /^Cerrar diciembre/ }))
  expect(screen.getByText(/Queda 1\sboleta por revisar/)).toBeTruthy()
})
