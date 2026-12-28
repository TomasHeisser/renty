#!/usr/bin/env bash
# Sube el script de Renty al proyecto "Renty" de Google Apps Script.
set -euo pipefail
cd "$(dirname "$0")/.."
node hosting/datos.ts
npx tsc -b
npx vitest run > /dev/null || { echo "✋ Hay pruebas que fallan: npx vitest run" >&2; exit 1; }
npx vite build --config script/vite.config.ts > /dev/null
cp script/appsscript.json script/listo/
clasp -P script/.clasp.json push --force
