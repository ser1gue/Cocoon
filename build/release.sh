#!/bin/bash
# Fabrique les versions Windows et Mac depuis Linux. Besoin de rcodesign (variable RCODESIGN).
set -e
cd "$(dirname "$0")/.."
rm -rf dist; npm run -s vendor
NODE_OPTIONS="--require $PWD/build/sans-wine.js" npx electron-builder --win nsis --x64 --publish never > /tmp/win.log 2>&1 & W=$!
npx electron-builder --mac dir --x64 --arm64 --publish never -c.directories.output=dist/mac > /tmp/mac.log 2>&1 & M=$!
wait $W; wait $M
pack() { # signature locale (sans compte Apple) : obligatoire pour les Mac à puce Apple
  "${RCODESIGN:-rcodesign}" sign "dist/mac/$1/Logiciel Familial.app" > "/tmp/sign-$1.log" 2>&1
  (cd "dist/mac/$1" && zip -qry "../../$2" "Logiciel Familial.app")
}
pack mac-arm64 Logiciel-Familial-Mac-puce-Apple.zip & A=$!
pack mac Logiciel-Familial-Mac-Intel.zip & B=$!
wait $A; wait $B
ls -la dist/*.exe dist/*.zip
