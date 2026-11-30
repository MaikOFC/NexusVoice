$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$clientPackage = Get-Content 'apps/client/package.json' -Raw | ConvertFrom-Json
$version = [string]$clientPackage.version
if ([string]::IsNullOrWhiteSpace($version)) {
  throw 'Nao consegui ler a versao de apps/client/package.json.'
}

$keyPath = Join-Path $env:USERPROFILE '.tauri\nexusvoice-updater.key'
if (-not (Test-Path -LiteralPath $keyPath -PathType Leaf)) {
  throw "Chave de assinatura nao encontrada em $keyPath."
}

$previousSigningKey = $env:TAURI_SIGNING_PRIVATE_KEY
try {
  $env:TAURI_SIGNING_PRIVATE_KEY = $keyPath
  npm run tauri --workspace=@nexusvoice/client -- build
  if ($LASTEXITCODE -ne 0) {
    throw 'O build do instalador falhou.'
  }
}
finally {
  if ($null -eq $previousSigningKey) {
    Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY -ErrorAction SilentlyContinue
  }
  else {
    $env:TAURI_SIGNING_PRIVATE_KEY = $previousSigningKey
  }
}

$bundleDirectory = Join-Path $repoRoot 'apps/client/src-tauri/target/release/bundle/nsis'
$assetName = "NexusVoice_${version}_x64-setup.exe"
$assetPath = Join-Path $bundleDirectory $assetName
$signaturePath = "$assetPath.sig"

if (-not (Test-Path -LiteralPath $assetPath -PathType Leaf)) {
  throw "O instalador esperado nao foi criado: $assetPath."
}
if (-not (Test-Path -LiteralPath $signaturePath -PathType Leaf)) {
  throw "A assinatura esperada nao foi criada: $signaturePath."
}

$signature = (Get-Content -LiteralPath $signaturePath -Raw).Trim()
if ([string]::IsNullOrWhiteSpace($signature)) {
  throw 'O arquivo de assinatura esta vazio.'
}

$tag = "v$version"
$manifest = @{
  version = $version
  notes = "NexusVoice $version"
  pub_date = (Get-Date).ToUniversalTime().ToString(
    'yyyy-MM-ddTHH:mm:ssZ',
    [Globalization.CultureInfo]::InvariantCulture
  )
  platforms = @{
    'windows-x86_64' = @{
      signature = $signature
      url = "https://github.com/MaikOFC/NexusVoice/releases/download/$tag/$assetName"
    }
  }
}

$manifestPath = Join-Path $bundleDirectory 'latest.json'
$manifestJson = ConvertTo-Json -InputObject $manifest -Depth 5
[System.IO.File]::WriteAllText(
  $manifestPath,
  $manifestJson,
  [System.Text.UTF8Encoding]::new($false)
)

Write-Host ''
Write-Host "Release preparada para v$version."
Write-Host 'Crie uma Release no GitHub com a tag correspondente e envie estes tres arquivos:'
Write-Host "  $assetPath"
Write-Host "  $signaturePath"
Write-Host "  $manifestPath"
