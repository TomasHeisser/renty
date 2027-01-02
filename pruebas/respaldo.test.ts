import { beforeEach, describe, expect, it, vi } from 'vitest'
import { COLECCIONES, leerTodo } from '../script/base.ts'
import { cadaMinuto, restaurar } from '../script/principal.ts'
import { copiasDeMas, respaldar } from '../script/respaldo.ts'
import { ejemplo } from '../src/almacen/ejemplo.ts'
import { type Fecha, sumarDias } from '../src/dominio/fechas.ts'
import { sinOrden } from './ayuda.ts'
import { googleDeMentira } from './google.ts'

let g: ReturnType<typeof googleDeMentira>
beforeEach(() => {
  g = googleDeMentira()
  const datos = ejemplo('2026-12-20')
  for (const lista of COLECCIONES) {
    for (const { id, ...dato } of lista === 'config' ? [datos.config] : datos[lista]) {
      g.poner(`${lista}/${id}`, dato)
    }
  }
})
const nombres = () => g.archivos.filter((a) => !a.borrado).map((a) => a.nombre)
const estado = () => g.sacar('servicio/estado')?.respaldo

describe('el respaldo', () => {
  it('guarda una copia por día, y la planilla de siempre', () => {
    respaldar('2027-01-05')
    respaldar('2027-01-05')
    respaldar('2027-01-06')
    expect(nombres()).toEqual([
      'Renty · Respaldo',
      'Renty · Respaldo 2027-01-05',
      'Renty · Respaldo 2027-01-06',
    ])
  })

  it('deja las de 30 días y la primera de cada mes', () => {
    const dias = Array.from({ length: 100 }, (_, i) => sumarDias('2027-01-05', i))
    const copias = dias.map((dia) => ({ id: dia, dia }))
    const sobran = new Set(copiasDeMas(copias).map((c) => c.dia))
    const quedan = dias.filter((dia) => !sobran.has(dia))
    expect(quedan).toHaveLength(33)
    expect(quedan.slice(0, 4)).toEqual(['2027-01-05', '2027-02-01', '2027-03-01', '2027-03-16'])
  })

  it('manda a la papelera solo las copias que hizo', () => {
    for (let i = 0; i < 40; i++) respaldar(sumarDias('2027-01-05', i) as Fecha)
    const borrados = g.archivos.filter((a) => a.borrado).map((a) => a.nombre)
    expect(borrados).toHaveLength(9)
    expect(borrados.every((n) => /^Renty · Respaldo 2027-01-\d\d$/.test(n))).toBe(true)
    expect(nombres()).toContain('Renty · Respaldo 2027-01-05')
  })

  it('si falla dice por qué y conserva la fecha del anterior', () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {})
    respaldar('2027-01-05')
    const antes = estado()
    g.sinPlanillas = 'Google no deja abrir la planilla'
    cadaMinuto(new Date(2027, 0, 6, 10, 0))
    expect(estado()).toEqual({ ...(antes as object), error: 'Google no deja abrir la planilla' })
    g.sinPlanillas = ''
    respaldar('2027-01-06')
    expect(estado()).toMatchObject({ error: '' })
    registro.mockRestore()
  })

  it('se puede volver a un día, y lo que había queda aparte', () => {
    respaldar('2027-01-05')
    const bien = sinOrden(leerTodo())
    // Un error que no cambia la cantidad llega al respaldo del día siguiente.
    for (const m of leerTodo().movimientos) {
      const { id, ...dato } = m
      g.poner(`movimientos/${id}`, { ...dato, monto: 1 })
    }
    const mal = sinOrden(leerTodo())
    respaldar('2027-01-06')
    g.propiedades.set('restaurarDia', '2027-01-05')
    expect(restaurar()).toContain('como estaban el 2027-01-05')
    expect(sinOrden(leerTodo())).toBe(bien)
    expect(g.propiedades.has('restaurarDia')).toBe(false)
    expect(nombres().at(-1)).toContain('antes de restaurar')
    // Sin elegir el día, vuelve al último.
    restaurar()
    expect(sinOrden(leerTodo())).toBe(mal)
    g.propiedades.set('restaurarDia', '2026-01-01')
    expect(() => restaurar()).toThrow('No hay una copia')
  })
})
