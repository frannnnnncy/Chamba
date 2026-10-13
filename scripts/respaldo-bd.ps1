# ============================================================================
# respaldo-bd.ps1 — respaldo de la base de datos del hotel (MySQL de XAMPP)
#
# Uso (clic derecho > "Ejecutar con PowerShell"), o desde una terminal:
#   powershell -ExecutionPolicy Bypass -File scripts\respaldo-bd.ps1
#
# Crea un archivo .sql con fecha y hora en la carpeta "respaldos" y borra los
# respaldos de más de 30 días. Para restaurar:
#   mysql -uroot hotel_system < respaldos\hotel_system_AAAA-MM-DD_HHMM.sql
#
# IMPORTANTE: una carpeta dentro de este mismo disco no protege si el disco
# falla. Copia la carpeta "respaldos" de vez en cuando a un USB o a la nube.
# ============================================================================

param(
    [string]$Destino = (Join-Path $PSScriptRoot '..\respaldos'),
    [string]$BaseDatos = 'hotel_system',
    [string]$Usuario = 'root',
    [string]$MysqlBin = 'C:\xampp\mysql\bin',
    [int]$DiasAConservar = 30
)

$ErrorActionPreference = 'Stop'
$dump = Join-Path $MysqlBin 'mysqldump.exe'
if (-not (Test-Path $dump)) { throw "No encuentro mysqldump en $dump. Ajusta -MysqlBin." }

New-Item -ItemType Directory -Force -Path $Destino | Out-Null
$archivo = Join-Path $Destino ("{0}_{1}.sql" -f $BaseDatos, (Get-Date -Format 'yyyy-MM-dd_HHmm'))

# Contraseña opcional: define la variable de entorno MYSQL_PWD antes de ejecutar
& $dump "-u$Usuario" --single-transaction --routines --triggers --default-character-set=utf8mb4 "--result-file=$archivo" $BaseDatos
if ($LASTEXITCODE -ne 0) { throw "mysqldump falló (código $LASTEXITCODE). ¿Está encendido MySQL?" }

$tam = [math]::Round((Get-Item $archivo).Length / 1KB, 1)
Write-Host "Respaldo creado: $archivo ($tam KB)"

# Limpieza de respaldos antiguos
Get-ChildItem -Path $Destino -Filter "${BaseDatos}_*.sql" |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$DiasAConservar) } |
    ForEach-Object { Remove-Item $_.FullName; Write-Host "Borrado respaldo antiguo: $($_.Name)" }
