#!/usr/bin/env bash
# AgroTech · retira lo que quedó de una demostración que se cerró sin Ctrl+C, para Linux.
# Conserva el almacenamiento persistente.
set -euo pipefail

if (($#)); then
  printf 'Uso: ./demo/detener-agrotech.sh\n' >&2
  exit 2
fi
cd "$(dirname "${BASH_SOURCE[0]}")/.."
exec node revision/iniciar.js --detener
