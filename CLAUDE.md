# Renty: contexto para Claude Code

App web de una sola persona para administrar alquileres. Leer primero [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md) y [docs/reglas-del-negocio.md](docs/reglas-del-negocio.md). El contexto privado está en `CLAUDE.local.md`, que git ignora.

## Reglas
1. **El repositorio es público:** nada de nombres, montos, teléfonos, direcciones ni identificadores reales, tampoco en issues, pull requests o commits.
2. **Con plata de por medio, ante la duda, preguntar.** No inventar montos.
3. **Los datos reales no se tocan para probar.** Se usa la demostración, el emulador o el proyecto de pruebas.
4. **Se publica en el real solo con el OK del dueño.**
5. Todo cambio entra por issue, rama y pull request, con las verificaciones en verde.
6. Una regla del negocio va en `src/dominio`, con su prueba. Un error se reproduce antes de corregirlo.
7. El script no pasa por las reglas de Firestore: escribe con la misma forma, sube `v` y pone su `op`.

## Datos
- La plata son centavos enteros; las fechas, texto ISO; los meses, `aaaa-mm`.
- Cada documento lleva `v` (sube de a uno), `op` (la operación que lo dejó así) y `opAntes`. Lo borrado queda marcado (`borrado: true`).

## Diseño
Criterio de las guías de Apple. Montos en el mismo borde; verde para la acción principal; rojo solo para lo que se debe o venció, siempre con una palabra al lado. Claro y oscuro.
