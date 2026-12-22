#Requires -Version 7
<#
.SYNOPSIS
  AgroTech · detiene la demostración con Expo Go si la ventana del arranque se cerró sin Ctrl+C (AT-15-002).

.DESCRIPTION
  Cierra PostgreSQL de forma controlada y retira el contenedor de la revisión y sus carpetas temporales.
  El volumen principal, los volúmenes históricos y las fotografías se conservan.
  La API y Expo comparten la ventana del arranque y se cierran con ella; la API, además, se cierra sola si desaparece el
  proceso principal. Si la demostración sigue en marcha, las carpetas temporales no se tocan.

.EXAMPLE
  pwsh -NoProfile -File .\demo\Detener-AgroTech.ps1
#>
[CmdletBinding()]
param([switch]$BorrarDatos, [switch]$IAReal)

$ErrorActionPreference = 'Stop'
if ($BorrarDatos) {
  throw 'El almacenamiento persistente está protegido. Consulte docs/desarrollo/ENTORNO_LOCAL.md.'
}
$raiz = Split-Path -Parent $PSScriptRoot
Push-Location $raiz
try {
  $argumentos = @('revision/iniciar.js', '--detener')
  if ($IAReal) { $argumentos += '--ia-real' }
  & node @argumentos
  $codigo = $LASTEXITCODE
} finally {
  Pop-Location
}
exit $codigo
