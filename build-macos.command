#!/bin/bash
set -e

cd "$(dirname "$0")"

echo ""
echo "========================================"
echo " DeskBill macOS Package Builder"
echo "========================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js is not installed."
  echo "Install Node.js LTS from https://nodejs.org and run this script again."
  exit 1
fi

echo "[1/4] Installing web app dependencies..."
npm install

echo ""
echo "[2/4] Building web app bundle..."
npx vite build --base=./

echo ""
echo "[3/4] Copying app bundle and icon into electron folder..."
rm -rf electron/dist
mkdir -p electron/assets
cp -R dist electron/dist
cp public/pwa-512x512.png electron/assets/icon.png

echo ""
echo "[4/4] Installing desktop packager and building macOS PKG + DMG + ZIP..."
cd electron
npm install
npm run dist:mac

echo ""
echo "========================================"
echo " Done! Look inside: electron/release/"
echo "========================================"
echo ""
