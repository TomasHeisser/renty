import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { avisar } from './avisos.ts'
import { olvidar, recordadoEn, recordar, seguirEscrito } from './recordar.ts'

type Borrador<T> = { valores: T; base: T }

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Pasa lo escrito a los datos de ahora. Solo queda lo que se tocó y nadie cambió en el medio: guardar
 * nunca deshace algo que se hizo en otra pantalla o en otro dispositivo.
 */
export function alDia<T extends object>({ valores, base }: Borrador<T>, inicial: T): Borrador<T> {
  const nuevos = { ...inicial }
  for (const campo of Object.keys(inicial) as (keyof T)[]) {
    const tocado = !igual(valores[campo], base[campo])
    if (tocado && igual(base[campo], inicial[campo])) nuevos[campo] = valores[campo]
  }
  return { valores: nuevos, base: inicial }
}

/**
 * Lo que se está escribiendo en un formulario. Si se sale sin guardar no se pierde: un aviso ofrece
 * seguir, y al volver está como se lo dejó. `vale` dice si lo que cambió alcanza para recordarlo.
 */
export function useBorrador<T extends object>(
  clave: string,
  inicial: T,
  nombre: string,
  vale: (valores: T) => boolean = () => true,
) {
  const [guardado, setGuardado] = useState<Borrador<T>>(
    () => recordadoEn<Borrador<T>>(clave) ?? { valores: inicial, base: inicial },
  )
  const borrador = igual(guardado.base, inicial) ? guardado : alDia(guardado, inicial)
  if (borrador !== guardado) setGuardado(borrador)
  const { valores } = borrador
  const navegar = useNavigate()
  const { pathname, search } = useLocation()
  const cambio = !igual(valores, inicial) && vale(valores)
  const ultimo = useRef({ borrador, cambio, pathname, search, navegar })
  ultimo.current = { borrador, cambio, pathname, search, navegar }
  const terminado = useRef(false)
  const montado = useRef(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: solo al salir de la pantalla.
  useEffect(() => {
    montado.current = true
    const dejar = seguirEscrito(() => {
      const u = ultimo.current
      return u.cambio && !terminado.current ? [clave, u.borrador] : null
    })
    return () => {
      dejar()
      montado.current = false
      // React monta dos veces en desarrollo: se espera a ver si vuelve.
      setTimeout(() => {
        const u = ultimo.current
        if (montado.current || terminado.current) return
        if (!u.cambio) {
          olvidar(clave)
          return
        }
        recordar(clave, u.borrador)
        avisar({
          texto: `Quedó sin guardar: ${nombre}`,
          accion: {
            nombre: 'Seguir',
            hacer: () =>
              u.navegar(
                { pathname: u.pathname, search: u.search },
                { state: { desdeRenty: true } },
              ),
          },
        })
      })
    }
  }, [clave])

  return {
    valores,
    cambio,
    poner: (nuevos: Partial<T>) => {
      // Después de guardar se puede seguir en la misma pantalla: lo nuevo también cuenta.
      terminado.current = false
      setGuardado((antes) => ({ ...antes, valores: { ...antes.valores, ...nuevos } }))
    },
    /** Ya se guardó: no queda nada pendiente. */
    terminar: () => {
      terminado.current = true
      olvidar(clave)
    },
    descartar: () => {
      olvidar(clave)
      setGuardado({ valores: inicial, base: inicial })
    },
  }
}
