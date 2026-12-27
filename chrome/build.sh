#!/bin/bash
# Builds build/airlock-chrome and a zip of it, using the same shorts.js and icons as Safari.
set -euo pipefail
cd "$(dirname "$0")"

OUT=build/airlock-chrome
rm -rf "$OUT" "$OUT.zip"
mkdir -p "$OUT"
cp manifest.json background.js lock.html lock.js "$OUT"
cp ../Extension/Resources/{shorts.js,icon-48.png,icon-128.png} "$OUT"
(cd build && zip -qrX airlock-chrome.zip airlock-chrome)
echo "Built $PWD/build/airlock-chrome.zip"
