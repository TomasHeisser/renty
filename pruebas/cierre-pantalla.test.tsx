// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import { enMemoria } from '../src/almacen/almacen.ts'
import { ConAlmacen } from '../src/almacen/contexto.tsx'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { CerrarMes } from '../src/cierre/CerrarMes.tsx'
import { ponerHoy } from '../src/comun/dia.ts'
import { cargar } from '../src/dominio/cobros.ts'
import { mesDeCaja } from '../src/dominio/cuentas.ts'
import { pesos, plataEnCampo } from '../src/dominio/plata.ts'
import { HOY, hacer } from './ayuda.ts'

it('al cerrar en enero muestra lo que había al terminar diciembre', async () => {
  let d = ejemplo(HOY)
  const ingreso = { tipo: 'Ingreso', concepto: 'Reintegro', categoria: 'Otros ingresos' } as const
  const donde = { unidad: 'General', cuenta: 'Banco', fecha: '2027-01-03' } as const
  d = hacer(d, cargar(d, { ...ingreso, ...donde, monto: pesos(500_000) }))
  ponerHoy('2027-01-05')
  const hay = mesDeCaja(d, '2027-01').esperado
  render(
    <ConAlmacen almacen={enMemoria(d)}>
      <MemoryRouter initialEntries={['/cierre']}>
        <CerrarMes />
      </MemoryRouter>
    </ConAlmacen>,
  )
  await userEvent.type(screen.getByLabelText('Banco'), plataEnCampo(hay.banco))
  await userEvent.type(screen.getByLabelText('Efectivo'), plataEnCampo(hay.efectivo))
  expect(screen.getByText('Lo que hay hoy de verdad')).toBeTruthy()
  expect(screen.getByText('Sin lo que se movió después: +$500.000')).toBeTruthy()
  expect(screen.getByText('Coincide')).toBeTruthy()
})
