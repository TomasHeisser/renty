# Cómo se trabaja

GitHub Flow: `main` siempre funciona y cada cambio entra por un pull request.

1. **Issue:** qué falta o qué falla, y cuándo se da por terminado.
2. **Rama** desde `main`: tipo, número de issue y tema, como `feat/12-descargar-excel`.
3. **Pull request** de un solo tema: qué cambia, por qué así y cómo probarlo.
4. **Verificaciones:** formato, tipos, pruebas, reglas de acceso, build, pantallas y análisis de seguridad. Si algo falla, no entra.
5. **Integración** con *squash*: cada pull request queda como un commit en `main`.

La meta son menos de 400 líneas por pull request. La incorporación inicial es la excepción: la app ya estaba escrita y se sumó por partes, cada una con sus pruebas.

## Títulos

[Conventional Commits](https://www.conventionalcommits.org/es/), en español: `tipo(área): descripción`.

- **Tipos:** `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`.
- **Áreas:** `app`, `ui`, `dominio`, `datos`, `movimientos`, `plata`, `boletas`, `contratos`, `cierre`, `resumen`, `config`, `script`.

## Pruebas

- Una cuenta o una regla del negocio va en `src/dominio`, siempre con su prueba.
- Un error se reproduce con una prueba antes de corregirlo.
- `pruebas/__snapshots__` guarda resultados ya comprobados. Si uno cambia, cambió una cuenta: se actualiza solo sabiendo por qué.

## Versiones

`vMAYOR.MENOR.CORRECCIÓN`, con sus notas. Una función nueva sube la del medio; un arreglo, la última.

## Datos personales

Nunca se suben nombres, montos, teléfonos, direcciones, identificadores ni planillas reales. Los datos propios van en `.env.production.local` y las notas en `CLAUDE.local.md`: git los ignora.
