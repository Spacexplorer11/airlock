#!/bin/bash
# Builds build/Airlock.app with its Safari extension inside, signed with this Mac's Apple
# Development certificate so macOS keeps its permissions between builds. Without a certificate it
# signs ad hoc, and Safari then loads the extension only while unsigned extensions are allowed.
set -euo pipefail
cd "$(dirname "$0")"

APP=build/Airlock.app
EXTENSION="$APP/Contents/PlugIns/AirlockShorts.appex"
TARGET=arm64-apple-macos27.0
IDENTITY=$(security find-identity -v -p codesigning | awk '/Apple Development/ {print $2; exit}')
if [ -z "$IDENTITY" ]; then
    echo "No Apple Development certificate found, so signing ad hoc. See the README."
    IDENTITY=-
fi

rm -rf build
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$EXTENSION/Contents/MacOS"
cp Airlock.icns "$APP/Contents/Resources/"
cp Info.plist "$APP/Contents/Info.plist"
cp Extension/Info.plist "$EXTENSION/Contents/Info.plist"
cp -R Extension/Resources "$EXTENSION/Contents/Resources"

xcrun swiftc -O -swift-version 5 -parse-as-library -target "$TARGET" -module-name Airlock \
    Sources/*.swift -o "$APP/Contents/MacOS/Airlock"
xcrun swiftc -O -swift-version 5 -parse-as-library -application-extension -target "$TARGET" \
    -module-name AirlockShorts -Xlinker -e -Xlinker _NSExtensionMain \
    Extension/Handler.swift -o "$EXTENSION/Contents/MacOS/AirlockShorts"

codesign --force --sign "$IDENTITY" --entitlements Extension/Extension.entitlements "$EXTENSION"
codesign --force --sign "$IDENTITY" "$APP"
echo "Built $PWD/$APP"
