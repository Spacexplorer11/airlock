#!/bin/bash
# Builds two versions, each as a folder and a zip in build/: airlock-chrome, and
# airlock-chrome-long with longer messages. Both use the same shorts.js and icons as Safari.
set -euo pipefail
cd "$(dirname "$0")"

rm -rf build
build() {
    local out=build/$1
    mkdir -p "$out"
    cp manifest.json background.js lock.html lock.js "$out"
    cp "$2" "$out/phrases.js"
    cp ../Extension/Resources/{shorts.js,caught.js,caught.html,caught-page.js,icon-48.png,icon-128.png} "$out"
    (cd build && zip -qrX "$1.zip" "$1")
    echo "Built $PWD/$out.zip"
}
build airlock-chrome phrases-normal.js
build airlock-chrome-long phrases-long.js
