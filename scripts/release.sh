#!/bin/sh
# Builds the signed, notarized app and zips it for a GitHub release.
# Needs the "Developer ID Application" certificate in the keychain and a
# notarization login stored as the keychain profile "speedcuber-notary":
#   xcrun notarytool store-credentials speedcuber-notary --apple-id <apple id> --team-id <team id>
set -e
cd "$(dirname "$0")/.."
VERSION="$(node -p "require('./package.json').version")"
APP=release/mac-arm64/SpeedCuber356.app
ZIP="release/SpeedCuber356-$VERSION-mac-arm64.zip"

APPLE_KEYCHAIN_PROFILE=speedcuber-notary npm run dist
codesign --verify --deep --strict "$APP"
xcrun stapler validate "$APP"
spctl --assess --type execute "$APP"
rm -f "$ZIP"
ditto -c -k --keepParent "$APP" "$ZIP"
echo "Ready: $ZIP"
