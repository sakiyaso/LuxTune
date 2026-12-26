#!/usr/bin/env bash
# Adds LuxTune to the desktop app launcher for the current user.
# Run once from the project folder: ./scripts/install-desktop.sh
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LAUNCHER="$APP_DIR/scripts/launch.sh"
DEST_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
DEST_FILE="$DEST_DIR/luxtune.desktop"

if [ ! -x "$LAUNCHER" ]; then
  echo "Missing or non-executable launcher: $LAUNCHER" >&2
  exit 1
fi

if [ ! -x "$APP_DIR/node_modules/.bin/electron" ]; then
  echo "Electron is not installed. Run 'npm install' in $APP_DIR first." >&2
  exit 1
fi

mkdir -p "$DEST_DIR"

cat > "$DEST_FILE" <<EOF
[Desktop Entry]
Type=Application
Name=LuxTune
Comment=Desktop music player
Exec="$LAUNCHER"
Path=$APP_DIR
Icon=audio-x-generic
Terminal=false
Categories=AudioVideo;Audio;Player;
StartupWMClass=LuxTune
EOF

chmod 644 "$DEST_FILE"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DEST_DIR" || true
fi

echo "Installed $DEST_FILE"
echo "LuxTune should now appear in your app launcher."