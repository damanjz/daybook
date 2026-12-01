#!/bin/sh
# Builds the Daybook Mac app into desktop/out:
#   Daybook-<version>-mac.dmg    one app for Apple Silicon and Intel Macs (macOS 10.15 or later)
# Runs on a Mac with Rust (https://rustup.rs) and Node 18+. GitHub runs it for you: .github/workflows/mac.yml.
# The app is not signed by Apple, so on first open the Mac asks for permission (see README).
# Usage (from the Daybook folder):  sh desktop/build-mac.sh
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
desk="$root/desktop"

# 1. Copy exactly the app files the browser version uses (no tests, docs or proxy)
rm -rf "$desk/dist" && mkdir -p "$desk/dist"
cp "$root/index.html" "$desk/dist/"
cp -R "$root/css" "$root/js" "$root/vendor" "$desk/dist/"
rm -f "$desk/dist/vendor/ocr/test.html"

# 2. Build one app for both kinds of Mac, packed in a disk image
rustup target add aarch64-apple-darwin x86_64-apple-darwin
cd "$desk"
npx --yes @tauri-apps/cli@2 build --target universal-apple-darwin --bundles dmg

# 3. Collect it
version=$(node -p "require('./tauri.conf.json').version")
mkdir -p "$desk/out"
dmg=$(ls -t "${CARGO_TARGET_DIR:-$desk/target}"/universal-apple-darwin/release/bundle/dmg/*.dmg | head -n 1)
cp "$dmg" "$desk/out/Daybook-$version-mac.dmg"
ls -l "$desk/out/Daybook-$version-mac.dmg"
