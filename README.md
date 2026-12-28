# Renty

App web para administrar los alquileres de una casa con varias unidades: quién debe, qué boletas hay que pagar, cómo se reparten los servicios y si la plata cierra a fin de mes. Se instala en el iPhone y en la Mac, y funciona sin señal.

La usa una sola persona, con sus datos. Este repositorio tiene solo el código: los ejemplos y las pruebas usan datos inventados.

## Qué hace

- **Cobrar** entero, en partes o mitad banco y mitad efectivo, y compensar lo que se deben las dos partes.
- **Boletas** que llegan por mail: las lee, calcula cuánto le toca a cada unidad y espera a que se acepten.
- **Contratos** con aumentos por índice (ICL), renovaciones, entradas y salidas.
- **Cierre del mes:** compara lo que hay con lo que debería haber.
- **Resumen** del mes y del año, y alquileres contra la inflación.
- **Deshacer** cualquier cambio, un respaldo diario en Drive y todos los datos en Excel.

## Cómo está armada

```
 iPhone / Mac                Firebase                Cuenta de Google
┌──────────────┐        ┌────────────────┐         ┌─────────────────────┐
│ App (front)  │ ─────► │ Firestore      │ ◄────── │ Script (por detrás) │
│ React        │ ◄───── │ (los datos)    │         │ Gmail y Drive       │
└──────────────┘        └────────────────┘         └─────────────────────┘
```

| Carpeta | Qué tiene |
|---|---|
| `src/dominio` | Las cuentas y las reglas del negocio, sin pantallas. Las usan la app y el script |
| `src/almacen` | Leer y guardar, y la demostración con datos inventados |
| `src/<pantalla>` | Una carpeta por sección |
| `script` | Google Apps Script: lee el mail, guarda los PDF y hace el respaldo |
| `firestore` | Las reglas de acceso y sus pruebas |
| `hosting`, `pwa` | La publicación, los encabezados de seguridad y el uso sin conexión |
| `pruebas` | Las cuentas, el script y recorridos en iPhone y Mac simulados |

React, TypeScript, Vite, Firebase y Google Apps Script.

## Probarla

Necesita Node 26. No hace falta ninguna cuenta: la demostración usa datos inventados.

```bash
npm ci
npm run demo
```

| Comando | Qué hace |
|---|---|
| `npm run demo` | La app en http://localhost:5199 (`?vacio`, `?lleno`, `?hoy=2026-12-20`) |
| `npm test` | Las cuentas, el script y el contraste de los colores |
| `npm run test:reglas` | Las reglas de acceso, contra el emulador (necesita Java 25) |
| `npm run test:pantallas` | Recorridos en iPhone y Mac simulados, con la demostración abierta |
| `npm run publicar pruebas` / `real` | Corre todo y publica |
| `./script/subir.sh` | Sube el script a Google |

Para publicarla con datos propios, ver [`.env.example`](.env.example).

## Documentación

- [Reglas del negocio](docs/reglas-del-negocio.md)
- [Decisiones](docs/decisiones.md)
- [Seguridad](docs/seguridad.md)
- [Cómo se trabaja](CONTRIBUTING.md)
