#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ASSET_DIR="$SCRIPT_DIR/../Revant/Assets.xcassets/AppIcon.appiconset"

# The legacy R mark is intentionally removed. Do not generate a replacement logo.
rm -f "$ASSET_DIR/AppIcon-1024.png" "$ASSET_DIR/Contents.json"
rmdir "$ASSET_DIR" 2>/dev/null || true
echo "Custom Revant app icon removed; no replacement logo generated."
