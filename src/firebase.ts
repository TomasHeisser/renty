import { initializeApp } from 'firebase/app'
import {
  browserPopupRedirectResolver,
  indexedDBLocalPersistence,
  initializeAuth,
} from 'firebase/auth'
import {
  clearIndexedDbPersistence,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
} from 'firebase/firestore'

// Estos datos identifican al proyecto y no son secretos: el acceso lo controlan el ingreso y las reglas.
// Igual no están en el código: se ponen al publicar (ver `.env.example`).
// La demostración no se conecta a nada, pero Firebase pide algún valor para arrancar.
const DEMO = '{"apiKey":"demo","projectId":"demo-renty"}'
const REAL = JSON.parse(import.meta.env.VITE_FIREBASE_REAL || DEMO)
const PRUEBAS = JSON.parse(import.meta.env.VITE_FIREBASE_PRUEBAS || DEMO)

/** Solo el sitio publicado usa los datos reales. Todo lo demás, los inventados. */
export const esReal = /^renty-casa\.(web\.app|firebaseapp\.com)$/.test(location.hostname)

const app = initializeApp(esReal ? REAL : PRUEBAS)

// La sesión se guarda en el dispositivo, para abrir la app sin conexión.
export const auth = initializeAuth(app, {
  persistence: indexedDBLocalPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
})
auth.languageCode = 'es'

// Guarda una copia en el dispositivo, para usar la app sin conexión y en varias pestañas.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
})

/** Borra la copia del dispositivo. Después hay que recargar: la base queda cerrada. */
export async function borrarCopiaLocal() {
  for (const clave of Object.keys(localStorage)) {
    if (clave.startsWith('renty:')) localStorage.removeItem(clave)
  }
  await terminate(db)
  await clearIndexedDbPersistence(db)
}
