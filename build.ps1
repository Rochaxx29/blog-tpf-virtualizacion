#!/usr/bin/env pwsh
# ============================================================
# build.ps1 - Script de compilacion y deploy para Windows
# TPF Virtualizacion - Blog Personal en Go
# ============================================================
# Uso:
#   .\build.ps1                       # Compilar
#   .\build.ps1 -Deploy               # Compilar y subir al CT Blog del lab
#   .\build.ps1 -Deploy -Env lab      # Idem (lab es el valor por defecto)
#   .\build.ps1 -Deploy -Env nap -BlogIP "X.X.X.X"   # Subir al CT Blog Debian de la NAP
# ============================================================

param(
    [switch]$Deploy,
    [ValidateSet("lab", "nap")]
    [string]$Env = "lab",
    [string]$BlogIP
)

$ErrorActionPreference = "Stop"

# Configuracion por entorno. Los archivos de infra de cada entorno se
# copian aparte (ver mensajes al final del deploy).
$EnvConfigs = @{
    lab = @{
        BlogIP = "192.168.100.200"
        ServiceKind = "openrc"
        ServiceFile = "infra\openrc-blog"
        ServiceDest = "/etc/init.d/blog"
        EnvFile = ""
        EnvDest = ""
        Caddy  = "infra\Caddyfile"
    }
    nap = @{
        BlogIP = ""  # sin default: hay que pasar -BlogIP
        ServiceKind = "systemd"
        ServiceFile = "infra\blog.service.nap"
        ServiceDest = "/etc/systemd/system/blog.service"
        EnvFile = "infra\blog.env.nap"
        EnvDest = "/etc/blog/blog.env"
        Caddy  = "infra\Caddyfile.nap"
    }
}

$EnvCfg = $EnvConfigs[$Env]
if (-not $BlogIP) { $BlogIP = $EnvCfg.BlogIP }
if (-not $BlogIP) {
    throw "Para -Env nap tenes que indicar la IP con -BlogIP <ip-del-CT-en-la-NAP>"
}

$BinaryName = "blog"
$SourceDir = ".\blog"
$FrontendDir = ".\blog\frontend"
$RemoteDir = "/var/www/blog"
$RemoteUser = "root"
$RepoRoot = (Get-Location).Path
$LocalGoCache = Join-Path $RepoRoot ".gocache"

function Invoke-Checked {
    param(
        [string]$Label,
        [scriptblock]$Command
    )

    & $Command
    if ($LASTEXITCODE -ne 0) {
        throw "$Label fallo con codigo $LASTEXITCODE"
    }
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  TPF Blog - Build Script" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

try {
    $goVersion = go version
    Write-Host "OK Go detectado: $goVersion" -ForegroundColor Green
} catch {
    Write-Error "Go no esta instalado. Descargarlo de: https://go.dev/dl/"
    exit 1
}

if (-not $env:GOCACHE) {
    New-Item -ItemType Directory -Force -Path $LocalGoCache | Out-Null
    $env:GOCACHE = $LocalGoCache
    Write-Host "OK GOCACHE local: $LocalGoCache" -ForegroundColor Green
}

try {
    $nodeVersion = node --version
    $npmVersion = npm --version
    Write-Host "OK Node detectado: $nodeVersion / npm $npmVersion" -ForegroundColor Green
} catch {
    Write-Error "Node.js y npm son necesarios para construir React/Tailwind."
    exit 1
}

Write-Host "`n[1/4] Construyendo frontend React/Tailwind..." -ForegroundColor Yellow
Push-Location $FrontendDir
try {
    if (-not (Test-Path "node_modules")) {
        npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install fallo" }
    }

    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build fallo" }
    Write-Host "OK Frontend generado en blog/static/app" -ForegroundColor Green
} finally {
    Pop-Location
}

Write-Host "`n[2/4] Descargando dependencias Go..." -ForegroundColor Yellow
Push-Location $SourceDir
try {
    go mod tidy
    if ($LASTEXITCODE -ne 0) { throw "go mod tidy fallo" }

    Write-Host "OK Dependencias listas" -ForegroundColor Green
    Write-Host "`n[3/4] Compilando Go para Linux/amd64..." -ForegroundColor Yellow

    $env:GOOS = "linux"
    $env:GOARCH = "amd64"
    $env:CGO_ENABLED = "0"

    go build -ldflags="-s -w" -o $BinaryName main.go
    if ($LASTEXITCODE -ne 0) { throw "go build fallo" }

    $size = (Get-Item $BinaryName).Length / 1MB
    Write-Host ("OK Binario '{0}' generado ({1:N1} MB)" -f $BinaryName, $size) -ForegroundColor Green
} finally {
    Remove-Item Env:GOOS -ErrorAction SilentlyContinue
    Remove-Item Env:GOARCH -ErrorAction SilentlyContinue
    Remove-Item Env:CGO_ENABLED -ErrorAction SilentlyContinue
    Pop-Location
}

if ($Deploy) {
    Write-Host "`n[4/4] Subiendo al contenedor $BlogIP (entorno: $Env)..." -ForegroundColor Yellow

    if (-not (Get-Command scp -ErrorAction SilentlyContinue)) {
        Write-Warning "scp no encontrado. Instalar OpenSSH o Git for Windows."
        exit 1
    }

    if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
        Write-Warning "ssh no encontrado. Instalar OpenSSH o Git for Windows."
        exit 1
    }

    $remote = "${RemoteUser}@${BlogIP}"

    Invoke-Checked "Crear directorios remotos" {
        ssh $remote "mkdir -p $RemoteDir/static $RemoteDir/templates /var/log/caddy /etc/blog && if id caddy >/dev/null 2>&1; then chown -R caddy:caddy /var/log/caddy; fi"
    }

    if ($EnvCfg.ServiceKind -eq "systemd") {
        Invoke-Checked "Detener servicio blog" {
            ssh $remote "if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files blog.service >/dev/null 2>&1; then systemctl stop blog || true; fi"
        }
    } else {
        Invoke-Checked "Detener servicio blog" {
            ssh $remote "if [ -x /etc/init.d/blog ]; then rc-service blog stop || true; fi"
        }
    }

    Invoke-Checked "Subir binario temporal" {
        scp "$SourceDir\$BinaryName" "${remote}:${RemoteDir}/${BinaryName}.new"
    }

    Invoke-Checked "Instalar binario" {
        ssh $remote "mv $RemoteDir/${BinaryName}.new $RemoteDir/$BinaryName && chmod +x $RemoteDir/$BinaryName"
    }

    Invoke-Checked "Subir templates" {
        scp -r "$SourceDir\templates\" "${remote}:${RemoteDir}/"
    }

    Invoke-Checked "Subir static" {
        scp -r "$SourceDir\static\" "${remote}:${RemoteDir}/"
    }

    if ($EnvCfg.ServiceKind -eq "systemd") {
        Invoke-Checked "Arrancar servicio blog" {
            ssh $remote "if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files blog.service >/dev/null 2>&1; then systemctl daemon-reload && systemctl start blog; else echo 'Servicio blog aun no instalado; copiar infra/blog.service.nap y /etc/blog/blog.env.'; fi"
        }
    } else {
        Invoke-Checked "Arrancar servicio blog" {
            ssh $remote "if [ -x /etc/init.d/blog ]; then rc-service blog start; else echo 'Servicio blog aun no instalado; copiar infra/openrc-blog y arrancar manualmente.'; fi"
        }
    }

    Write-Host "OK Deploy completado en $BlogIP (entorno: $Env)" -ForegroundColor Green
    Write-Host "Blog disponible en: http://$BlogIP/" -ForegroundColor Cyan
    Write-Host "`nRecorda que la config de infra ($Env) se copia aparte si cambio:" -ForegroundColor Gray
    if ($EnvCfg.ServiceKind -eq "systemd") {
        Write-Host "  scp $($EnvCfg.ServiceFile) root@${BlogIP}:$($EnvCfg.ServiceDest)" -ForegroundColor Gray
        Write-Host "  scp $($EnvCfg.EnvFile) root@${BlogIP}:$($EnvCfg.EnvDest)    # editar <NAP_DB_IP> antes" -ForegroundColor Gray
        Write-Host "  scp $($EnvCfg.Caddy) root@${BlogIP}:/etc/caddy/Caddyfile" -ForegroundColor Gray
        Write-Host "  ssh root@$BlogIP 'systemctl daemon-reload; systemctl enable blog; systemctl restart blog; systemctl restart caddy'" -ForegroundColor Gray
    } else {
        Write-Host "  scp $($EnvCfg.ServiceFile) root@${BlogIP}:$($EnvCfg.ServiceDest)" -ForegroundColor Gray
        Write-Host "  scp $($EnvCfg.Caddy) root@${BlogIP}:/etc/caddy/Caddyfile" -ForegroundColor Gray
        Write-Host "  ssh root@$BlogIP 'chmod +x /etc/init.d/blog; rc-service blog restart; rc-service caddy restart'" -ForegroundColor Gray
    }
} else {
    Write-Host "`n[4/4] Deploy omitido (usar -Deploy para subir al CT)" -ForegroundColor Gray
}

Write-Host "`nOK Build finalizado`n" -ForegroundColor Green
