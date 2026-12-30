#!/bin/bash
# Builds build/airlock-chrome and a zip of it, sharing its pop-up, messages and icons with Safari.
set -euo pipefail
cd "$(dirname "$0")"

OUT=build/airlock-chrome
rm -rf build
mkdir -p "$OUT"
cp manifest.json background.js name.js lock.html lock.js "$OUT"
cp ../Extension/Resources/{messages.js,shorts.js,caught.js,caught.html,caught-page.js,icon-48.png,icon-128.png} "$OUT"
(cd build && zip -qrX airlock-chrome.zip airlock-chrome)
echo "Built $PWD/$OUT.zip"
