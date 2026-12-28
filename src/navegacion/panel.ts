import { createContext, use } from 'react'

type Panel = {
  /** Qué lugar ocupa la pantalla. Sin esto, está sola. `hoja`: sube desde abajo, en el teléfono. */
  lugar?: 'lista' | 'detalle' | 'hoja'
  /** Lo que está abierto al lado de la lista. */
  abierto?: string | undefined
}

export const ContextoPanel = createContext<Panel>({})
export const usePanel = () => use(ContextoPanel)

/** Lo que necesita una fila que abre su detalle: se marca, y cambiar de fila no llena el historial. */
export function useFila(ruta: string) {
  const { lugar, abierto } = usePanel()
  return {
    'data-fila': lugar && ruta,
    'aria-current': abierto === ruta || undefined,
    replace: abierto !== undefined && lugar === 'lista',
  }
}
