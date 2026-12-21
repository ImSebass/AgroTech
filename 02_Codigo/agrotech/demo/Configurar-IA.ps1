#Requires -Version 7
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$ruta = Join-Path $raiz 'api/.env.ia.local'

if (-not (Test-Path -LiteralPath $ruta)) {
  $archivo = [IO.File]::Open($ruta, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
  try {
    $plantilla = [Text.Encoding]::UTF8.GetBytes("CLOUDFLARE_ACCOUNT_ID=IDENTIFICADOR_FICTICIO`r`nCLOUDFLARE_API_TOKEN=TOKEN_FICTICIO`r`n")
    $archivo.Write($plantilla, 0, $plantilla.Length)
  } finally {
    $archivo.Dispose()
  }
  $usuario = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
  $acl = Get-Acl -LiteralPath $ruta
  $acl.SetAccessRuleProtection($true, $false)
  $acl.SetAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($usuario, 'FullControl', 'Allow'))
  Set-Acl -LiteralPath $ruta -AclObject $acl
}

Start-Process -FilePath 'notepad.exe' -ArgumentList ('"{0}"' -f $ruta)
