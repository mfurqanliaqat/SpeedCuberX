#!/bin/sh
# Builds build/icon.icns from build/icon.svg. Needs rsvg-convert (brew install librsvg).
set -e
cd "$(dirname "$0")/.."
SET="$(mktemp -d)/icon.iconset"
mkdir "$SET"
for s in 16 32 128 256 512; do
  rsvg-convert -w "$s" -h "$s" build/icon.svg -o "$SET/icon_${s}x${s}.png"
  rsvg-convert -w "$((s * 2))" -h "$((s * 2))" build/icon.svg -o "$SET/icon_${s}x${s}@2x.png"
done
iconutil -c icns "$SET" -o build/icon.icns
