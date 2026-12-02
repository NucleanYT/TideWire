# Tidewire installer for Windows (Windows PowerShell 5.1 or PowerShell 7)
#   irm https://raw.githubusercontent.com/NucleanYT/tidewire/main/install.ps1 | iex
#
# Everything runs inside a script block so nothing (like $ErrorActionPreference) leaks into your shell.
& {
  $repo = 'NucleanYT/tidewire'
  $tarball = "https://codeload.github.com/$repo/tar.gz/refs/heads/main"
  function Fail($msg) { Write-Host "x $msg" -ForegroundColor Red }

  Write-Host "~~ installing Tidewire from github.com/$repo" -ForegroundColor Cyan

  # Call node.exe and npm.cmd directly. Plain "npm" resolves to npm.ps1, which Windows
  # blocks when PowerShell scripts are disabled (the default on most PCs).
  $node = Get-Command node.exe -ErrorAction SilentlyContinue
  $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if (-not $node -or -not $npm) {
    Fail 'Tidewire needs Node.js 20 or newer.'
    Write-Host '  Install it with:  winget install OpenJS.NodeJS.LTS'
    Write-Host '  (or from https://nodejs.org), then open a NEW PowerShell window and run this again.'
    return
  }

  $ver = (& $node.Source -v) -replace '^v', ''
  $major = 0
  [void][int]::TryParse(($ver -split '\.')[0], [ref]$major)
  if ($major -lt 20) {
    Fail "Node $ver is too old; Tidewire needs v20 or newer. Update with: winget upgrade OpenJS.NodeJS.LTS"
    return
  }
  Write-Host "  using Node $ver"

  # npm prints warnings on stderr; only its exit code decides success.
  & $npm.Source install -g $tarball --no-fund --no-audit --loglevel=error
  if ($LASTEXITCODE -ne 0) {
    Fail 'npm install failed (see the messages above).'
    Write-Host '  If it mentions a network or proxy error, check your connection and run this again.'
    return
  }

  $prefix = ((& $npm.Source prefix -g) | Select-Object -First 1).Trim()

  # When PowerShell can't run scripts, remove npm's tidewire.ps1 wrapper so that typing
  # "tidewire" uses tidewire.cmd instead, which always works.
  $policy = [string](Get-ExecutionPolicy)
  if (@('Restricted', 'AllSigned', 'Undefined') -contains $policy) {
    $shim = Join-Path $prefix 'tidewire.ps1'
    if (Test-Path $shim) { Remove-Item $shim -Force -ErrorAction SilentlyContinue }
  }

  # Make sure npm's global folder is on PATH (the Node installer normally does this).
  $parts = ($env:Path -split ';') | ForEach-Object { $_.TrimEnd('\') }
  if ($parts -notcontains $prefix.TrimEnd('\')) {
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $newPath = if ($userPath) { $userPath.TrimEnd(';') + ';' + $prefix } else { $prefix }
    [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
    $env:Path = $env:Path.TrimEnd(';') + ';' + $prefix
    Write-Host "  added $prefix to your PATH"
  }

  $cmd = Join-Path $prefix 'tidewire.cmd'
  $installed = if (Test-Path $cmd) { (& $cmd --version) | Select-Object -First 1 } else { '' }
  if (-not $installed) {
    Fail "npm finished but $cmd is missing. Try: npm.cmd install -g $tarball"
    return
  }

  Write-Host ''
  Write-Host "OK Tidewire $installed is installed." -ForegroundColor Green
  Write-Host '  next:  tidewire onboard'
  if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
    Write-Host '  tip: for private local models, install Ollama:  winget install Ollama.Ollama'
  }
}
