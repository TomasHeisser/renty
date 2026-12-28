import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'
import { encabezados } from './hosting/encabezados.ts'
import { serviceWorker } from './pwa/plugin.ts'

export default defineConfig({
  plugins: [react(), serviceWorker()],
  build: {
    rolldownOptions: {
      output: {
        // Las dependencias pesan mucho más que Renty y cambian poco: aparte, una versión nueva no
        // obliga a descargarlas otra vez.
        codeSplitting: { groups: [{ name: 'dependencias', test: /node_modules/ }] },
      },
    },
  },
  // Los mismos encabezados que en el sitio publicado, para ver antes qué bloquean.
  preview: { headers: encabezados('renty-pruebas.firebaseapp.com') },
  test: {
    // Sin esto las hojas de estilo llegan vacías y no se puede probar el contraste.
    css: true,
    setupFiles: './src/comun/preparar.ts',
    // Las de las reglas necesitan el emulador: npm run test:reglas.
    exclude: [...configDefaults.exclude, 'firestore/**'],
  },
})
