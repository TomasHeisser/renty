import { defineConfig } from 'vite'

/** Junta todo en un solo archivo, como lo espera Google Apps Script. */
const FUNCIONES = ['cadaMinuto', 'instalar', 'apagar', 'restaurar']

export default defineConfig({
  build: {
    outDir: 'script/listo',
    target: 'es2020',
    minify: false,
    lib: {
      entry: 'script/principal.ts',
      formats: ['iife'],
      name: 'Renty',
      fileName: () => 'Codigo.js',
    },
    rolldownOptions: {
      output: {
        // Solo se pueden ejecutar funciones declaradas a la vista.
        footer: FUNCIONES.map(
          (f) =>
            `function ${f}() { const r = Renty.${f}(); if (typeof r === 'string') console.log(r) }`,
        ).join('\n'),
      },
    },
  },
  publicDir: false,
})
