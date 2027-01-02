// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { enMemoria } from '../src/almacen/almacen.ts'
import { ConAlmacen } from '../src/almacen/contexto.tsx'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { ponerHoy } from '../src/comun/dia.ts'
import { cobrar, corregir, pendientesDe } from '../src/dominio/cobros.ts'
import type { Datos, Movimiento } from '../src/dominio/tipos.ts'
import { EditarMovimiento } from '../src/movimientos/EditarMovimiento.tsx'
import { HOY, hacer, mov } from './ayuda.ts'

afterEach(cleanup)
const pesos = (n: number) => n * 100

/** Los datos con un alquiler cobrado entero. */
function cobrado(): { d: Datos; m: Movimiento } {
  const d = ejemplo(HOY)
  const m = d.movimientos.find(
    (x) => x.estado === 'Pendiente' && x.categoria === 'Alquiler' && !x.parteDe,
  )
  if (!m) throw new Error('El ejemplo no tiene un alquiler pendiente')
  const nuevo = { ...m, estado: 'Cobrado', cuenta: 'Banco', fecha: HOY, vencia: m.fecha } as const
  return {
    d: { ...d, movimientos: d.movimientos.map((x) => (x.id === m.id ? nuevo : x)) },
    m: nuevo,
  }
}
const saldos = (d: Datos, m: Movimiento) =>
  d.movimientos.filter((x) => x.parteDe === m.id && x.estado === 'Pendiente')

describe('bajar el monto de algo cobrado entero', () => {
  it('si pagó de menos, lo que falta queda pendiente, con su vencimiento', () => {
    const { d, m } = cobrado()
    const plan = corregir(d, m.id, { monto: m.monto - pesos(21_000), dejarSaldo: true }, true)
    expect(plan.mensaje).toContain('quedan $21.000 pendientes')
    const despues = hacer(d, plan)
    expect(mov(despues, m.id)).toMatchObject({ monto: m.monto - pesos(21_000), estado: 'Cobrado' })
    const [saldo, ...otros] = saldos(despues, m)
    expect(otros).toEqual([])
    expect(saldo).toMatchObject({
      monto: pesos(21_000),
      fecha: m.vencia,
      persona: m.persona,
      periodo: m.periodo,
      cuenta: '',
    })
    expect(saldo).not.toHaveProperty('vinculo')
    expect(pendientesDe(despues, m.persona).some((x) => x.id === saldo?.id)).toBe(true)
  })

  it('al cobrar lo que faltaba, vuelve a ser uno solo por el total', () => {
    const { d, m } = cobrado()
    let despues = hacer(
      d,
      corregir(d, m.id, { monto: m.monto - pesos(21_000), dejarSaldo: true }, true),
    )
    const ids = saldos(despues, m).map((x) => x.id)
    despues = hacer(
      despues,
      cobrar(
        despues,
        {
          ...{ persona: m.persona, ids, banco: pesos(21_000), efectivo: 0, fecha: HOY },
          ...{ descuentos: [], sobranteAAjuste: false, permitirCerrado: false },
        },
        HOY,
      ),
    )
    expect(mov(despues, m.id)).toMatchObject({ monto: m.monto, parteDe: '' })
    expect(despues.movimientos).toHaveLength(d.movimientos.length)
  })

  it('si fue una rebaja, no queda nada', () => {
    const { d, m } = cobrado()
    const despues = hacer(d, corregir(d, m.id, { monto: m.monto - pesos(21_000) }, true))
    expect(saldos(despues, m)).toEqual([])
  })

  const abrir = (d: Datos, id: string) => {
    ponerHoy(HOY)
    const almacen = enMemoria(d)
    render(
      <ConAlmacen almacen={almacen}>
        <MemoryRouter initialEntries={[`/movimientos/${id}`]}>
          <Routes>
            <Route path="/movimientos/:id" element={<EditarMovimiento />} />
            <Route path="*" element={<p>Otra pantalla</p>} />
          </Routes>
        </MemoryRouter>
      </ConAlmacen>,
    )
    return () => almacen.leer().datos as Datos
  }
  const escribir = async (monto: string) => {
    await userEvent.clear(screen.getByLabelText('Monto'))
    await userEvent.type(screen.getByLabelText('Monto'), monto)
  }

  it('la pantalla lo propone tildado, y se puede destildar', async () => {
    const { d, m } = cobrado()
    const datos = abrir(d, m.id)
    expect(screen.queryByLabelText(/^Dejar/)).toBeNull()
    await escribir(String(m.monto / 100 - 21_000))
    const casilla = screen.getByLabelText(/^Dejar \$21\.000 pendientes/) as HTMLInputElement
    expect(casilla.checked).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(saldos(datos(), m)).toHaveLength(1)
    cleanup()

    const otros = abrir(d, m.id)
    await escribir(String(m.monto / 100 - 21_000))
    await userEvent.click(screen.getByLabelText(/^Dejar \$21\.000 pendientes/))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(saldos(otros(), m)).toEqual([])
    expect(mov(otros(), m.id).monto).toBe(m.monto - pesos(21_000))
  })

  it('no lo ofrece en un gasto, ni si se sube el monto, ni si ya hay un saldo', async () => {
    const { d, m } = cobrado()
    abrir(d, m.id)
    await escribir(String(m.monto / 100 + 21_000))
    expect(screen.queryByLabelText(/^Dejar/)).toBeNull()
    cleanup()
    const conSaldo = hacer(
      d,
      corregir(d, m.id, { monto: m.monto - pesos(21_000), dejarSaldo: true }, true),
    )
    abrir(conSaldo, m.id)
    await escribir('1000')
    expect(screen.queryByLabelText(/^Dejar/)).toBeNull()
    cleanup()
    const gasto = d.movimientos.find((x) => x.tipo === 'Gasto' && x.estado === 'Pagado')
    abrir(d, gasto?.id ?? '')
    await escribir('1')
    expect(screen.queryByLabelText(/^Dejar/)).toBeNull()
  })
})
