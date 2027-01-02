// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { enMemoria } from '../src/almacen/almacen.ts'
import { ConAlmacen } from '../src/almacen/contexto.tsx'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { Boletas } from '../src/boletas/Boletas.tsx'
import { UnaBoleta } from '../src/boletas/UnaBoleta.tsx'
import { ponerHoy } from '../src/comun/dia.ts'
import { UnSeguro } from '../src/configuracion/Seguros.tsx'
import type { Datos } from '../src/dominio/tipos.ts'
import { HOY } from './ayuda.ts'

afterEach(cleanup)

function abrir(datos: Datos, ruta: string) {
  ponerHoy(HOY)
  const almacen = enMemoria(datos)
  render(
    <ConAlmacen almacen={almacen}>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route path="/boletas" element={<Boletas />} />
          <Route path="/boletas/:id" element={<UnaBoleta />} />
          <Route path="/seguros/:id" element={<UnSeguro />} />
          <Route path="*" element={<p>Otra pantalla</p>} />
        </Routes>
      </MemoryRouter>
    </ConAlmacen>,
  )
  return almacen
}
const conNota = (notas: string) => {
  const d = ejemplo(HOY)
  const boletas = d.boletas.map((b) => (b.id === 'b-agua1' ? { ...b, notas } : b))
  return { ...d, boletas }
}
const estado = (almacen: ReturnType<typeof enMemoria>) =>
  almacen.leer().datos?.boletas.find((b) => b.id === 'b-agua1')?.estado

describe('una boleta por revisar', () => {
  it('muestra lo que hay que mirar, y pide confirmarlo', async () => {
    const almacen = abrir(
      conNota('OJO: llegó otra del mismo vencimiento por $150.000'),
      '/boletas/b-agua1',
    )
    expect(screen.getByText(/llegó otra del mismo vencimiento/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Aceptar y cargar' }))
    expect(estado(almacen)).toBe('porRevisar')
    await userEvent.click(screen.getByText('Aceptar igual'))
    await userEvent.click(screen.getByRole('button', { name: 'Aceptar y cargar' }))
    expect(estado(almacen)).toBe('cargada')
  })

  it('lo demás se muestra sin pedir nada', async () => {
    const almacen = abrir(conNota('ASSA informa deuda vencida de $10.000'), '/boletas/b-agua1')
    expect(screen.getByText('ASSA informa deuda vencida de $10.000')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Aceptar y cargar' }))
    expect(estado(almacen)).toBe('cargada')
  })
})

describe('aceptar desde la lista', () => {
  const agua = { name: 'Aceptar y cargar Agua' }

  it('carga todas las cuotas, igual que con la boleta abierta', async () => {
    const lista = abrir(ejemplo(HOY), '/boletas')
    await userEvent.click(screen.getByRole('button', agua))
    const desdeLista = lista.leer().datos
    cleanup()
    const una = abrir(ejemplo(HOY), '/boletas/b-agua1')
    await userEvent.click(screen.getByRole('button', { name: 'Aceptar y cargar' }))
    const resumen = (d?: Datos) =>
      d?.movimientos.map((m) => [m.concepto, m.persona, m.monto, m.estado, m.fecha])
    expect(estado(lista)).toBe('cargada')
    expect(resumen(desdeLista ?? undefined)).toEqual(resumen(una.leer().datos ?? undefined))
  })

  it('si hay algo para leer antes, hay que abrirla', () => {
    abrir(conNota('ASSA informa deuda vencida de $10.000'), '/boletas')
    expect(screen.getByText('Agua')).toBeTruthy()
    expect(screen.queryByRole('button', agua)).toBeNull()
  })
})

describe('un monto que no se entiende no se guarda como cero', () => {
  it('en una boleta', async () => {
    const d = conNota('')
    const almacen = abrir(d, '/boletas/b-agua1?corregir')
    const segundo = screen.getAllByLabelText('Monto')[1] as HTMLInputElement
    await userEvent.clear(segundo)
    await userEvent.type(segundo, '12000,5,0')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByText('No se entiende el monto.')).toBeTruthy()
    expect(almacen.leer().datos?.boletas).toEqual(d.boletas)
  })

  it('en un seguro', async () => {
    const d = ejemplo(HOY)
    const almacen = abrir(d, '/seguros/s1')
    const costo = screen.getByLabelText('Costo')
    await userEvent.clear(costo)
    await userEvent.type(costo, '12000,5,0')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByText('No se entiende el monto.')).toBeTruthy()
    expect(almacen.leer().datos?.seguros).toEqual(d.seguros)
  })
})
