#!/usr/bin/env sh
# Tidewire installer for Linux and macOS
#   curl -fsSL https://raw.githubusercontent.com/NucleanYT/tidewire/main/install.sh | sh
set -e
REPO="NucleanYT/tidewire"
TARBALL="https://codeload.github.com/$REPO/tar.gz/refs/heads/main"

say() { printf '%s\n' "$*"; }
say "∿∿ installing Tidewire from github.com/$REPO"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  say "✗ Tidewire needs Node.js 20 or newer (with npm)."
  if command -v pacman >/dev/null 2>&1; then say "  install it with:  sudo pacman -S nodejs npm"
  elif command -v apt >/dev/null 2>&1; then say "  install it with:  sudo apt install nodejs npm   (or get v20+ from https://nodejs.org)"
  elif command -v dnf >/dev/null 2>&1; then say "  install it with:  sudo dnf install nodejs npm"
  elif command -v brew >/dev/null 2>&1; then say "  install it with:  brew install node"
  else say "  get it from https://nodejs.org"; fi
  exit 1
fi

major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$major" -lt 20 ]; then
  say "✗ Node $(node -v) is too old; Tidewire needs v20 or newer (https://nodejs.org)."
  exit 1
fi

prefix=$(npm prefix -g)
if [ -w "$prefix/lib" ] 2>/dev/null || [ -w "$prefix" ]; then
  npm install -g "$TARBALL"
else
  say "→ npm's global folder ($prefix) needs root, using sudo"
  sudo npm install -g "$TARBALL"
fi

say ""
say "✓ installed $(tidewire --version 2>/dev/null || echo tidewire)"
say "  next:  tidewire onboard"
if ! command -v ollama >/dev/null 2>&1; then
  say "  tip: for private local models, install Ollama: https://ollama.com/download"
fi
