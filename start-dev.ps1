$ErrorActionPreference = "Stop"

$projectRoot = $PSScriptRoot
$backendDir = Join-Path $projectRoot "backend"
$frontendEnvPath = Join-Path $projectRoot "frontend\.env.local"
$apiUrl = "http://127.0.0.1:8000"
$healthUrl = "$apiUrl/api/health"

function Get-ApiHealth {
    try {
        return Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
    } catch {
        return $null
    }
}

function Start-ProjectWindow([string]$scriptPath) {
    Start-Process -FilePath "powershell.exe" -ArgumentList @(
        "-NoExit",
        "-ExecutionPolicy", "Bypass",
        "-File", "`"$scriptPath`""
    ) | Out-Null
}

# Keep local reviews on this machine's backend, even if the env file was changed.
$envLines = @()
if (Test-Path -LiteralPath $frontendEnvPath) {
    $envLines = @(Get-Content -LiteralPath $frontendEnvPath)
}
$apiSetting = "NEXT_PUBLIC_API_URL=$apiUrl"
$settingIndex = -1
for ($index = 0; $index -lt $envLines.Count; $index++) {
    if ($envLines[$index] -match '^NEXT_PUBLIC_API_URL=') {
        $settingIndex = $index
        break
    }
}
if ($settingIndex -ge 0) {
    $envLines[$settingIndex] = $apiSetting
} else {
    $envLines += $apiSetting
}
Set-Content -LiteralPath $frontendEnvPath -Value $envLines -Encoding utf8

$health = Get-ApiHealth
if (-not $health) {
    Write-Host "Starting the backend..."
    Start-ProjectWindow (Join-Path $projectRoot "run-backend.ps1")
    for ($attempt = 0; $attempt -lt 40 -and -not $health; $attempt++) {
        Start-Sleep -Milliseconds 500
        $health = Get-ApiHealth
    }
}

if (-not $health) {
    throw "The backend did not become ready. Check its terminal window for errors."
}
if (-not $health.gemini_configured) {
    throw "Gemini is not configured. Add GEMINI_API_KEY to backend\.env, then run this script again. The key value is never displayed."
}
Write-Host "Backend ready with Gemini configured ($($health.model))."

$frontendReady = $false
try {
    $null = Invoke-WebRequest -Uri "http://localhost:3000" -TimeoutSec 2 -UseBasicParsing
    $frontendReady = $true
} catch {
    $frontendReady = $false
}
if (-not $frontendReady) {
    Write-Host "Starting the frontend..."
    Start-ProjectWindow (Join-Path $projectRoot "run-frontend.ps1")
    for ($attempt = 0; $attempt -lt 40 -and -not $frontendReady; $attempt++) {
        Start-Sleep -Milliseconds 500
        try {
            $null = Invoke-WebRequest -Uri "http://localhost:3000" -TimeoutSec 2 -UseBasicParsing
            $frontendReady = $true
        } catch {
            $frontendReady = $false
        }
    }
}

if (-not $frontendReady) {
    throw "The frontend did not become ready. Check its terminal window for errors."
}

Write-Host "Code Mentor is ready: http://localhost:3000"
Start-Process "http://localhost:3000"
