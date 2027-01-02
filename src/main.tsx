import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
// Primero la base: define el orden de las capas de estilos.
import './estilos/tokens.css'
import './estilos/base.css'
import './estilos/imprimir.css'
import { App } from './App.tsx'
import { recuperar } from './comun/recordar.ts'
import { aplicarTema } from './comun/tema.ts'

const raiz = document.getElementById('root')
if (!raiz) throw new Error('No se encontró el elemento #root en index.html')

// Antes de dibujar nada, para que no se vea primero con los otros colores.
aplicarTema()
recuperar()

// Safari en iPhone solo aplica `:active` si la página escucha los toques.
document.addEventListener('touchstart', () => {}, { passive: true })

// Un enlace arrastrado dejaría su dirección en el campo donde se lo suelte.
document.addEventListener('dragstart', (evento) => {
  if (evento.target instanceof Element && evento.target.closest('a')) evento.preventDefault()
})

// Lo resuelve `useDesplazar`, que espera a que lleguen los datos.
history.scrollRestoration = 'manual'

// En la demostración, los datos inventados se cargan antes. Lo publicado no los incluye.
if (import.meta.env.VITE_DEMO) await import('./almacen/demo.ts')

createRoot(raiz).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
