import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { useEffect, useState } from 'react'
import { auth, borrarCopiaLocal } from '../firebase.ts'

export type Sesion = { email: string }

/** `undefined` mientras se averigua si hay una sesión guardada; `null` si no hay. */
export function useSesion(): Sesion | null | undefined {
  const [sesion, setSesion] = useState<Sesion | null>()

  useEffect(() => {
    let estaba = false
    return onAuthStateChanged(auth, async (usuario) => {
      if (usuario) {
        estaba = true
        setSesion({ email: usuario.email ?? '' })
      } else if (estaba) {
        // Corre en cada pestaña abierta: la última en cerrarse es la que logra borrar.
        await borrarCopiaLocal().catch(() => {})
        location.assign('/')
      } else {
        setSesion(null)
      }
    })
  }, [])

  return sesion
}

export async function entrarConGoogle() {
  const proveedor = new GoogleAuthProvider()
  // Deja elegir la cuenta siempre, aunque el navegador ya tenga una abierta.
  proveedor.setCustomParameters({ prompt: 'select_account' })
  await signInWithPopup(auth, proveedor)
}

export const salir = () => signOut(auth)

const PROBLEMAS: Record<string, string | null> = {
  // La persona cerró la ventana: no es un error.
  'auth/popup-closed-by-user': null,
  'auth/cancelled-popup-request': null,
  'auth/popup-blocked':
    'El navegador bloqueó la ventana de Google. Permití las ventanas emergentes y probá de nuevo.',
  'auth/network-request-failed': 'No hay conexión. Conectate a internet y probá de nuevo.',
}

/** Qué decir cuando falla el ingreso, o `null` si no hace falta decir nada. */
export function problemaDeIngreso(error: unknown): string | null {
  const codigo = error instanceof Error && 'code' in error ? String(error.code) : ''
  const problema = PROBLEMAS[codigo]
  return problema === undefined
    ? 'No se pudo abrir tu cuenta. Probá de nuevo en un rato.'
    : problema
}
