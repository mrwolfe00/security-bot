$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force -Path private,inbox | Out-Null
if (!(Test-Path private/password)) {
    $bytes = New-Object byte[] 24
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    [Convert]::ToBase64String($bytes) | Set-Content private/password -Encoding ascii
}
if (!(Test-Path config/inventory.json)) {
    '[]' | Set-Content config/inventory.json -Encoding ascii
}
docker compose up -d --build --wait
