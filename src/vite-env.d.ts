/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Con esto la app corre con datos inventados. Solo en la Mac. */
  readonly VITE_DEMO?: string
  // Los datos propios de quien usa Renty: ver `.env.example`.
  readonly VITE_FIREBASE_REAL?: string
  readonly VITE_FIREBASE_PRUEBAS?: string
  readonly VITE_CASA?: string
  readonly VITE_LOCALES?: string
  readonly VITE_ALQUILER_PROPIO?: string
  readonly VITE_LEGALES?: string
  readonly VITE_FAMILIA?: string
  readonly VITE_DOMICILIO?: string
  readonly VITE_CARPETAS?: string
  readonly VITE_CARPETA_RESPALDOS?: string
}

interface Window {
  rentyDemo?: import('./almacen/almacen.ts').Almacen
}
