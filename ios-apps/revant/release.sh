#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${REVANT_BUILD_NUMBER:?Numéro de build App Store requis}"
: "${REVANT_APPLE_TEAM:?Équipe de distribution Apple requise}"
[[ "$REVANT_BUILD_NUMBER" =~ ^[1-9][0-9]*$ && "$REVANT_APPLE_TEAM" =~ ^[A-Z0-9]{10}$ ]]
[[ "$(uname -s)" == Darwin ]]
xcodegen generate --spec project.yml
output="$PWD/build/distribution-$REVANT_BUILD_NUMBER"
mkdir -p "$output"
archive="$output/Revant.xcarchive"
xcodebuild -project Revant.xcodeproj -scheme Revant -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" \
  DEVELOPMENT_TEAM="$REVANT_APPLE_TEAM" CURRENT_PROJECT_VERSION="$REVANT_BUILD_NUMBER" archive
cat >"$output/export.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>destination</key><string>export</string>
<key>teamID</key><string>$REVANT_APPLE_TEAM</string>
<key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$archive" -exportOptionsPlist "$output/export.plist" -exportPath "$output/export"
test -s "$output/export/Revant.ipa"
echo "Archive locale pour TestFlight · $output/export/Revant.ipa"
