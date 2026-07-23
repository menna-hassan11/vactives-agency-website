#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "Install Node.js 20 or newer first."; exit 1; }
[ -f .env ] || cp .env.example .env
printf 'Open http://localhost:3000 in your browser.\n'
node server.js
