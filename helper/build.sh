#!/bin/sh
# Builds HerdrNotify.app with Herdr's own icon and ad-hoc signs it for this Mac.
# Requires Xcode Command Line Tools (`xcode-select --install`) for swiftc and codesign.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
out=${1:-"${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/macos-notify/bin"}
app="$out/HerdrNotify.app"

[ "$(uname -s)" = "Darwin" ] || { echo "HerdrNotify.app is macOS-only." >&2; exit 1; }
command -v swiftc >/dev/null 2>&1 || { echo "swiftc not found. Run: xcode-select --install" >&2; exit 1; }
command -v codesign >/dev/null 2>&1 || { echo "codesign not found. Run: xcode-select --install" >&2; exit 1; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp/HerdrNotify.app/Contents/MacOS" "$tmp/HerdrNotify.app/Contents/Resources"
swiftc -O -o "$tmp/HerdrNotify.app/Contents/MacOS/HerdrNotify" "$here/main.swift"
cp "$here/Info.plist" "$tmp/HerdrNotify.app/Contents/Info.plist"

herdr_app=$(mdfind "kMDItemCFBundleIdentifier == 'dev.herdr.app'" 2>/dev/null | head -n 1 || true)
icon="${herdr_app:-/Applications/Herdr.app}/Contents/Resources/Herdr.icns"
if [ -f "$icon" ]; then
  cp "$icon" "$tmp/HerdrNotify.app/Contents/Resources/Herdr.icns"
else
  echo "Warning: Herdr.icns not found; notifications will use default icon." >&2
fi

codesign --force --sign - "$tmp/HerdrNotify.app"

mkdir -p "$out"
rm -rf "$app"
mv "$tmp/HerdrNotify.app" "$app"
echo "Built $app"
