#!/usr/bin/env bash
# Starts LuxTune from the project folder. Used by the desktop entry.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

unset ELECTRON_RUN_AS_NODE
npm run build
exec node_modules/.bin/electron .