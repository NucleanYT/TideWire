# Tidewire installer for Windows (PowerShell)
#   irm https://raw.githubusercontent.com/NucleanYT/tidewire/main/install.ps1 | iex
$ErrorActionPreference = 'Stop'
$repo = 'NucleanYT/tidewire'
$tarball = "https://codeload.github.com/$repo/tar.gz/refs/heads/main"

Write-Host "~~ installing Tidewire from github.com/$repo" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Get-Command npm -ErrorAction SilentlyContinue)) {
  Write-Host "x Tidewire needs Node.js 20 or newer." -ForegroundColor Red
  Write-Host "  Install it with:  winget install OpenJS.NodeJS.LTS"
  Write-Host "  (or from https://nodejs.org), then open a NEW PowerShell window and run this again."
  return
}

$major = [int](node -p "process.versions.node.split('.')[0]")
if ($major -lt 20) {
  Write-Host "x Node $(node -v) is too old; Tidewire needs v20 or newer. Update with: winget upgrade OpenJS.NodeJS.LTS" -ForegroundColor Red
  return
}

# npm on Windows installs global packages into %APPDATA%\npm, so no admin is needed.
& npm install -g $tarball
if ($LASTEXITCODE -ne 0) {
  Write-Host "x npm install failed (see the messages above)." -ForegroundColor Red
  return
}

Write-Host ""
Write-Host "OK Tidewire is installed." -ForegroundColor Green

# npm creates tidewire.ps1, which PowerShell blocks when scripts are disabled.
$policy = Get-ExecutionPolicy
if ($policy -eq 'Restricted' -or $policy -eq 'AllSigned') {
  Write-Host "  PowerShell blocks scripts on this PC, so type " -NoNewline
  Write-Host "tidewire.cmd" -ForegroundColor Yellow -NoNewline
  Write-Host " instead of tidewire,"
  Write-Host "  or allow your own scripts once with:  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned"
}

Write-Host "  next:  tidewire onboard"
if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
  Write-Host "  tip: for private local models, install Ollama: winget install Ollama.Ollama"
}
