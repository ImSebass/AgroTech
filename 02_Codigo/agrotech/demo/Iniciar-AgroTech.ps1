#Requires -Version 7
<#
.SYNOPSIS
  AgroTech · demostración con Expo Go en la red local (AT-15-002). Un solo comando.

.DESCRIPTION
  1. Requisitos: Node.js 22.13 o superior y Docker.
  2. Red: detecta la IP privada del equipo (Wi-Fi o cable) en cada arranque; nunca usa localhost ni 127.0.0.1.
  3. Docker en marcha.
  4. Imagen local de PostgreSQL/PostGIS (no descarga nada).
  5. Dependencias ya instaladas de la API y de la app (no instala nada).
  6-12. revision/iniciar.js --expo-go: base de demostración persistente (solo en 127.0.0.1), verificación del esquema existente,
        datos ficticios con fotos reales, API y WebSocket, fotos locales, simulador de pagos, comprobación de salud,
        Expo para Expo Go y código QR.
  Ctrl+C detiene todo y retira solo lo que creó este arranque. Si la ventana se cerró, use Detener-AgroTech.ps1.

.PARAMETER Ip
  IP privada que se usará si el equipo tiene varias redes (por ejemplo, Wi-Fi y cable). Por defecto, la detectada.
.PARAMETER Cuentas
  Consulta las cuentas de la demostración activa desde otra terminal local, sin reiniciar Metro.
.PARAMETER PruebaUnaImagen
  Con -IAReal, inicia una demostración temporal de diagnóstico con un único intento de imagen.

.EXAMPLE
  pwsh -NoProfile -File .\demo\Iniciar-AgroTech.ps1
#>
[CmdletBinding()]
param([string]$Ip, [switch]$DatosTemporales, [switch]$IASimulada, [switch]$IAReal, [switch]$PruebaUnaImagen, [switch]$Cuentas)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot   # 02_Codigo/agrotech
$imagen = 'postgis/postgis:17-3.5'

function Paso([string]$n, [string]$texto) { Write-Host "[$n/12] $texto" -ForegroundColor Cyan }
function Detener-ConError([string]$texto) { Write-Host "ERROR: $texto" -ForegroundColor Red; exit 2 }

if ($Cuentas) {
  if ($PSBoundParameters.Count -ne 1) { Detener-ConError 'Use -Cuentas como único parámetro.' }
  & node (Join-Path $raiz 'revision/iniciar.js') --cuentas
  exit $LASTEXITCODE
}
if ($IAReal -and $IASimulada) {
  Detener-ConError '-IAReal es incompatible con -IASimulada.'
}
if ($PruebaUnaImagen -and -not $IAReal) { Detener-ConError '-PruebaUnaImagen requiere -IAReal.' }

Paso 1 'Requisitos'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Detener-ConError 'No se encuentra Node.js. Instale Node.js 22 LTS (22.13 o superior).' }
$version = (& node -v).TrimStart('v')
if ([version]$version -lt [version]'22.13.0') { Detener-ConError "Node.js $version es antiguo: se necesita 22.13 o superior (SDK 58 de Expo)." }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Detener-ConError 'No se encuentra Docker. Abra Docker Desktop.' }
Write-Host "      Node.js $version · Docker disponible"

Paso 2 'Red local'
$perfiles = Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.IPv4Connectivity -ne 'Disconnected' }
if (-not $perfiles) { Detener-ConError 'El equipo no está conectado a ninguna red. Conéctelo a la misma Wi-Fi que el teléfono.' }
foreach ($p in $perfiles) {
  Write-Host "      $($p.InterfaceAlias): red «$($p.Name)», perfil $($p.NetworkCategory)"
  if ($p.NetworkCategory -eq 'Public') {
    Write-Host '      AVISO: esta red está marcada como Pública en Windows. Si el teléfono no conecta, márquela como Privada' -ForegroundColor Yellow
    Write-Host '      (Configuración › Red e Internet › Wi-Fi › propiedades de la red) solo si es su red de confianza.' -ForegroundColor Yellow
  }
}
Write-Host '      La IP exacta la detecta el paso 6 en cada arranque (sirve aunque cambie de red).'

Paso 3 'Docker en marcha'
& docker info --format '{{.ServerVersion}}' *> $null
if ($LASTEXITCODE -ne 0) { Detener-ConError 'Docker no responde. Abra Docker Desktop, espere a que diga «Engine running» y repita.' }

Paso 4 "Imagen local $imagen"
& docker image inspect $imagen *> $null
if ($LASTEXITCODE -ne 0) { Detener-ConError "Falta la imagen $imagen en este equipo. Descárguela una vez con: docker pull $imagen" }

Paso 5 'Dependencias instaladas'
foreach ($d in 'api', 'app') {
  if (-not (Test-Path (Join-Path $raiz "$d/node_modules"))) { Detener-ConError "Faltan las dependencias de $d (02_Codigo/agrotech/$d/node_modules). Ejecute npm ci en esa carpeta una vez." }
}

Paso 6 'Base de demostración, migraciones, datos ficticios, API, WebSocket, fotos, simulador de pagos, comprobaciones y Expo (pasos 6 a 12)'
Write-Host '      Si Windows pregunta por Node.js en el Firewall: permita SOLO «Redes privadas».' -ForegroundColor Yellow
$argumentos = @('revision/iniciar.js', '--expo-go')
if ($Ip) { $argumentos += @('--ip', $Ip) }
if ($DatosTemporales) { $argumentos += '--datos-temporales' }
if ($IASimulada) { $argumentos += '--ia-simulada' }
if ($IAReal) { $argumentos += '--ia-real' }
if ($PruebaUnaImagen) { $argumentos += '--prueba-una-imagen' }
Push-Location $raiz
try {
  & node @argumentos
  $codigo = $LASTEXITCODE
} finally {
  Pop-Location
}
exit $codigo
