import { useState } from 'react'
import { useGuardar } from '../almacen/contexto.tsx'
import {
  aceptar,
  type BoletaCompleta,
  estaCompleta,
  porQueNo,
  previa,
  tieneOjo,
} from '../dominio/boletas.ts'
import { Aviso, type Boleta, type Datos } from '../dominio/tipos.ts'

const calcular = (b: BoletaCompleta, datos: Datos, pct?: Record<string, number>) => {
  try {
    return { p: previa(b, datos, pct), problema: '' }
  } catch (error) {
    if (!(error instanceof Aviso)) throw error
    return { p: null, problema: error.message }
  }
}

const sinRepetir = (textos: string[]) => [...new Set(textos)].filter(Boolean)

/** Cómo quedaría cada cuota al aceptarla, y todo lo que hay para decir antes. */
export function revisar(cuotas: Boleta[], datos: Datos, pct?: Record<string, number>) {
  const vistas = cuotas.map((b) => ({
    b,
    completa: estaCompleta(b),
    motivo: estaCompleta(b) ? porQueNo(b, datos) : '',
    ...(estaCompleta(b) ? calcular(b, datos, pct) : { p: null, problema: '' }),
  }))
  const seCargan = vistas.filter((v) => v.completa && !v.motivo)
  const mal = sinRepetir(seCargan.flatMap((v) => [v.problema, ...(v.p?.bloqueos ?? [])]))
  const avisos = sinRepetir([
    ...cuotas.filter((b) => !b.faltaPdf && !tieneOjo(b)).map((b) => b.notas),
    ...seCargan.flatMap((v) => v.p?.avisos ?? []),
  ])
  const confirmar = sinRepetir(seCargan.flatMap((v) => v.p?.confirmar ?? []))
  const listo = vistas.every((v) => v.completa) && seCargan.length > 0 && mal.length === 0
  // Si hay algo para leer antes, se acepta con la boleta abierta.
  const directo =
    listo &&
    seCargan.length === vistas.length &&
    !avisos.length &&
    !confirmar.length &&
    !cuotas.some((b) => b.faltaPdf || b.notas)
  return { vistas, seCargan, mal, avisos, confirmar, listo, directo }
}

type Opciones = NonNullable<Parameters<typeof aceptar>[2]>

export function useAceptar(datos: Datos) {
  const { guardarConConexion } = useGuardar()
  const [ocupado, setOcupado] = useState(false)
  async function aceptarlas(cuotas: Boleta[], opciones: Opciones = {}) {
    const ids = cuotas.map((b) => b.id)
    setOcupado(true)
    let mostrado: ReturnType<typeof aceptar> | undefined
    try {
      mostrado = aceptar(datos, ids, opciones)
    } catch (error) {
      if (!(error instanceof Aviso)) throw error
    }
    const plan = await guardarConConexion(
      (d) => aceptar(d, ids, opciones),
      mostrado && { mostrado },
    )
    setOcupado(false)
    return plan
  }
  return { ocupado, aceptarlas }
}
