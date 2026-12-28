// Publica Renty y sus reglas: `npm run publicar pruebas` o `npm run publicar real`.
// La versión anterior queda guardada: en Firebase, Hosting › Historial de versiones › Revertir.
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { datosPropios } from './datos.ts'
import { cache, encabezados } from './encabezados.ts'

const FIREBASE = 'firebase-tools@16.0.1'
const PROYECTOS: Record<string, string> = { pruebas: 'renty-pruebas', real: 'renty-casa' }

const destino = process.argv[2] ?? ''
const proyecto = PROYECTOS[destino]
if (!proyecto) throw new Error('¿A dónde? npm run publicar pruebas, o npm run publicar real.')

const { RENTY_DUENO: dueno = '' } = datosPropios()

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
if (destino === 'real') {
  // Lo que usa Tomás tiene que poder encontrarse siempre en GitHub.
  if (git('status', '--porcelain')) throw new Error('Hay cambios sin commitear.')
  git('fetch', '--quiet')
  if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) {
    throw new Error('El último commit no es el de GitHub: falta un push o un pull.')
  }
}

function correr(orden: string, ...args: string[]): Promise<void> {
  return new Promise((bien, mal) =>
    spawn(orden, args, { stdio: 'inherit' }).on('close', (codigo) =>
      codigo ? mal(new Error(`Falló: ${orden} ${args.join(' ')}`)) : bien(),
    ),
  )
}
await Promise.all(['lint', 'test', 'test:reglas', 'build'].map((s) => correr('npm', 'run', s)))

const lista = (valores: Record<string, string>) =>
  Object.entries(valores).map(([key, value]) => ({ key, value }))
// En el código, las reglas dejan entrar a una cuenta de ejemplo. Se publican con la de verdad.
const EJEMPLO = 'alguien@example.com'
const reglas = readFileSync('firestore/firestore.rules', 'utf8')
if (reglas.split(EJEMPLO).length !== 2) throw new Error('No encuentro la cuenta en las reglas.')
const publicadas = 'firestore/publicadas.rules'
writeFileSync(publicadas, reglas.replace(EJEMPLO, dueno.toLowerCase()))

writeFileSync(
  'firebase.json',
  JSON.stringify({
    firestore: { rules: publicadas },
    hosting: {
      public: 'dist',
      headers: [
        {
          source: '**',
          headers: lista({
            ...encabezados(`${proyecto}.firebaseapp.com`),
            'Cache-Control': cache('/'),
          }),
        },
        { source: '/assets/**', headers: lista({ 'Cache-Control': cache('/assets/') }) },
      ],
      // Todas las pantallas comparten el mismo HTML. Un archivo que falta tiene que dar error.
      rewrites: [{ source: '!/@(assets)/**', destination: '/index.html' }],
    },
  }),
)
const mensaje = git('log', '-1', '--format=%h %s')
await correr(
  'npx',
  ...['--yes', FIREBASE, 'deploy', '--only', 'hosting,firestore:rules'],
  ...['--project', proyecto, '--message', mensaje],
)
