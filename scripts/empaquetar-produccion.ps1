# ============================================================================
# empaquetar-produccion.ps1 — deja el sistema listo para subir al servidor (Plesk)
#
# Uso (desde la carpeta del proyecto):
#   powershell -ExecutionPolicy Bypass -File scripts\empaquetar-produccion.ps1
#
# Resultado: despliegue\hotel-servidor.zip  (+ la carpeta despliegue\hotel-servidor)
# Súbelo a Plesk y sigue DESPLIEGUE-PLESK.md (viene dentro del zip).
# Necesita Node.js 20+ y conexión a internet (para generar el package-lock).
# ============================================================================

$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$salida = Join-Path $raiz 'despliegue'
$carpeta = Join-Path $salida 'hotel-servidor'

function Paso($texto) { Write-Host "`n==> $texto" -ForegroundColor Cyan }
function Ejecutar($directorio, $comando) {
    Push-Location $directorio
    try { cmd /c $comando; if ($LASTEXITCODE -ne 0) { throw "Falló: $comando" } } finally { Pop-Location }
}

Paso 'Compilando el backend'
Ejecutar (Join-Path $raiz 'backend') 'npm run build'

Paso 'Compilando la pantalla (frontend)'
# La pantalla de producción debe hablar con el MISMO servidor que la entrega (ruta relativa /api).
# Estas variables tienen prioridad sobre el archivo frontend\.env (que apunta a localhost:3000 en tu PC).
$env:VITE_API_URL = '/api'
$env:VITE_SOCKET_URL = '/'   # "/" = mismo servidor (un texto vacío borraría la variable en PowerShell)
Ejecutar (Join-Path $raiz 'frontend') 'npm run build'
Remove-Item Env:\VITE_API_URL, Env:\VITE_SOCKET_URL -ErrorAction SilentlyContinue
# "tsc -b" deja un vite.config.js generado que podría pisar al .ts en desarrollo: se borra
Remove-Item (Join-Path $raiz 'frontend\vite.config.js'), (Join-Path $raiz 'frontend\vite.config.d.ts') -ErrorAction SilentlyContinue

# Seguro de calidad: si el compilado conserva una dirección local, se detiene
$conLocalhost = Get-ChildItem (Join-Path $raiz 'frontend\dist\assets') -Filter '*.js' | Select-String -Pattern 'localhost:3000' -List
if ($conLocalhost) { throw "La pantalla compilada todavía apunta a localhost:3000 ($($conLocalhost[0].Filename)). Revisa frontend\.env." }

Paso 'Armando la carpeta del servidor'
if (Test-Path $carpeta) { Remove-Item $carpeta -Recurse -Force }
New-Item -ItemType Directory -Force -Path $carpeta | Out-Null

# Backend compilado (sin mapas de código ni scripts de desarrollo, que traen contraseñas de prueba)
Copy-Item (Join-Path $raiz 'backend\dist') (Join-Path $carpeta 'dist') -Recurse
Get-ChildItem (Join-Path $carpeta 'dist') -Recurse -Filter '*.map' | Remove-Item -Force
$scripts = Join-Path $carpeta 'dist\scripts'
if (Test-Path $scripts) { Remove-Item $scripts -Recurse -Force }

# Pantalla compilada: el backend la sirve desde la carpeta "public"
Copy-Item (Join-Path $raiz 'frontend\dist') (Join-Path $carpeta 'public') -Recurse
Get-ChildItem (Join-Path $carpeta 'public') -Recurse -Filter '*.map' | Remove-Item -Force

# package.json solo con lo necesario para ejecutar (sin TypeScript ni herramientas de desarrollo)
$pkg = Get-Content (Join-Path $raiz 'backend\package.json') -Raw | ConvertFrom-Json
$limpio = [ordered]@{
    name = $pkg.name
    version = $pkg.version
    private = $true
    main = 'dist/index.js'
    scripts = [ordered]@{ start = 'node dist/index.js' }
    dependencies = $pkg.dependencies
    engines = $pkg.engines
}
$limpio | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $carpeta 'package.json') -Encoding UTF8

# Archivos de apoyo
Copy-Item (Join-Path $raiz 'backend\.env.production.example') (Join-Path $carpeta 'ENV-EJEMPLO.txt')
Copy-Item (Join-Path $raiz 'DESPLIEGUE-PLESK.md') (Join-Path $carpeta 'DESPLIEGUE-PLESK.md')
$bd = Join-Path $carpeta 'base-de-datos'
New-Item -ItemType Directory -Force -Path $bd | Out-Null
Copy-Item (Join-Path $raiz 'database\produccion\*.sql') $bd
# Solo migraciones NUEVAS: las que ya están dentro de 01_estructura.sql (lista en
# database\produccion\migraciones-incluidas.txt) no se incluyen, porque en una instalación
# nueva darían error. Para una actualización, el paquete trae únicamente lo pendiente.
$incluidas = Get-Content (Join-Path $raiz 'database\produccion\migraciones-incluidas.txt') | Where-Object { $_.Trim() }
$nuevas = Get-ChildItem (Join-Path $raiz 'database\migrations') -Filter '*.sql' | Where-Object { $incluidas -notcontains $_.Name }
if ($nuevas) {
    $mig = Join-Path $bd 'migraciones'
    New-Item -ItemType Directory -Force -Path $mig | Out-Null
    $nuevas | Copy-Item -Destination $mig
    Write-Host "Migraciones nuevas incluidas: $($nuevas.Name -join ', ')"
}

Paso 'Generando package-lock.json (versiones exactas de las librerías)'
Ejecutar $carpeta 'npm install --package-lock-only --omit=dev --no-audit --no-fund'

Paso 'Creando el .zip'
$zip = Join-Path $salida 'hotel-servidor.zip'
if (Test-Path $zip) { Remove-Item $zip -Force }
# tar.exe (incluido en Windows 10/11) crea un zip estándar con rutas con "/"; Compress-Archive de PowerShell 5
# usa "\" y en un servidor Linux las carpetas quedarían como archivos con nombres raros.
$elementos = Get-ChildItem $carpeta | ForEach-Object { $_.Name }
& "$env:SystemRoot/System32/tar.exe" -a -c -f $zip -C $carpeta @elementos
if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear el .zip' }

$mb = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Host "`nListo: $zip ($mb MB)" -ForegroundColor Green
Write-Host 'Siguiente paso: abre DESPLIEGUE-PLESK.md y sigue la guía.' -ForegroundColor Green
