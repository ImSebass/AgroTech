#!/usr/bin/env bash
# AgroTech · demostración con Expo Go en la red local, para Linux.
# Equivale a Iniciar-AgroTech.ps1: comprueba los requisitos y delega en revision/iniciar.js.
set -euo pipefail

IMAGEN='postgis/postgis:17-3.5'
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

uso() {
  cat <<'AYUDA'
Uso: ./demo/iniciar-agrotech.sh [opciones]

  (sin opciones)     Demostración con datos temporales: se borran al pulsar Ctrl+C.
  --ip <IP>          Usa esa IP privada si el equipo tiene varias redes.
  --ia-simulada      Añade sugerencias e imágenes de IA simuladas, sin Internet.
  --persistente      Usa el almacenamiento persistente. Solo en equipos donde ya se activó.
  --web              Abre la versión web en http://127.0.0.1:8100, sin teléfono ni Expo Go.
  --cuentas          Muestra las cuentas de una demostración en marcha, desde otra terminal.
  --ayuda            Muestra esta ayuda.
AYUDA
}

fallar() { printf 'ERROR: %s\n' "$1" >&2; exit 2; }

persistente=0
web=0
opciones=()
while (($#)); do
  case "$1" in
    --ip)
      [[ -n "${2:-}" ]] || fallar 'Indique la dirección: --ip 192.168.1.23'
      opciones+=(--ip "$2")
      shift
      ;;
    --ia-simulada) opciones+=(--ia-simulada) ;;
    --persistente) persistente=1 ;;
    --web) web=1 ;;
    --cuentas) exec node "$RAIZ/revision/iniciar.js" --cuentas ;;
    -h | --ayuda | --help) uso; exit 0 ;;
    *) uso >&2; fallar "Opción desconocida: $1" ;;
  esac
  shift
done
if ((web)) && { ((persistente)) || ((${#opciones[@]})); }; then
  fallar '--web se usa sin otras opciones.'
fi

command -v node >/dev/null || fallar 'No se encuentra Node.js. Instale Node.js 22.13 o superior.'
node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 13) ? 0 : 1)' \
  || fallar "Node.js $(node -v) es antiguo: se necesita 22.13 o superior."
command -v docker >/dev/null || fallar 'No se encuentra Docker. Instale Docker Engine.'
docker info >/dev/null 2>&1 \
  || fallar 'Docker no responde. Inícielo (sudo systemctl start docker) y compruebe que su usuario está en el grupo «docker».'
docker image inspect "$IMAGEN" >/dev/null 2>&1 \
  || fallar "Falta la imagen de la base de datos. Descárguela una vez: docker pull $IMAGEN"
for modulo in api app; do
  [[ -d "$RAIZ/$modulo/node_modules" ]] \
    || fallar "Faltan las dependencias de $modulo. Ejecute: npm --prefix \"$RAIZ/$modulo\" ci"
done

cd "$RAIZ"
if ((web)); then exec node revision/iniciar.js; fi
((persistente)) || opciones+=(--datos-temporales)
exec node revision/iniciar.js --expo-go "${opciones[@]}"
