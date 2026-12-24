#!/bin/sh
# Builds the iPhone app, has Apple sign it, and with --upload sends it to TestFlight.
#   ASC_KEY_ID=… ASC_ISSUER_ID=… sh app/phone/testflight.sh [--upload]
# The key is ~/.appstoreconnect/private_keys/AuthKey_<id>.p8, an API key of the team with the Admin role.
# No certificate is needed on this Mac: Xcode signs in the cloud.
set -eu
cd "$(dirname "$0")"
: "${ASC_KEY_ID:?}" "${ASC_ISSUER_ID:?}"
key=${ASC_KEY_PATH:-$HOME/.appstoreconnect/private_keys/AuthKey_$ASC_KEY_ID.p8}
team=$(plutil -extract ios.team raw -o - mygo.json)
build=${BUILD_NUMBER:-$(date -u +%Y%m%d%H%M)}
# Another rsync earlier on the path breaks the export.
PATH="/usr/bin:$PATH"; export PATH

go tool mygo build -platform ios
out=$PWD/build/testflight
rm -rf "$out"
mkdir -p "$out/App.xcarchive/Products/Applications"
unzip -q build/ios-arm64/*.ipa -d "$out/ipa"
mv "$out"/ipa/Payload/*.app "$out/App.xcarchive/Products/Applications/"
app=$(ls "$out/App.xcarchive/Products/Applications")
info=$out/App.xcarchive/Products/Applications/$app/Info.plist
plutil -replace CFBundleVersion -string "$build" "$info"
# MyGo sets ITSAppUsesNonExemptEncryption to false. That is what App Store Connect made of the answers for this app: standard
# algorithms only, and not available in France. Answer its questions again before either changes.

id=$(plutil -extract CFBundleIdentifier raw "$info")
version=$(plutil -extract CFBundleShortVersionString raw "$info")
cat >"$out/App.xcarchive/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>ApplicationProperties</key><dict>
<key>ApplicationPath</key><string>Applications/$app</string>
<key>Architectures</key><array><string>arm64</string></array>
<key>CFBundleIdentifier</key><string>$id</string>
<key>CFBundleShortVersionString</key><string>$version</string>
<key>CFBundleVersion</key><string>$build</string>
<key>Team</key><string>$team</string>
</dict>
<key>ArchiveVersion</key><integer>2</integer>
<key>CreationDate</key><date>$(date -u +%Y-%m-%dT%H:%M:%SZ)</date>
<key>Name</key><string>Shikigami</string>
<key>SchemeName</key><string>Shikigami</string>
</dict></plist>
EOF
cat >"$out/export.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>destination</key><string>export</string>
<key>teamID</key><string>$team</string>
<key>signingStyle</key><string>automatic</string>
<key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
EOF
xcodebuild -exportArchive -archivePath "$out/App.xcarchive" -exportPath "$out/signed" -exportOptionsPlist "$out/export.plist" \
  -allowProvisioningUpdates -authenticationKeyPath "$key" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID"
ipa=$(ls "$out"/signed/*.ipa)
echo "$version ($build): $ipa"
[ "${1:-}" = --upload ] || exit 0
xcrun altool --upload-app -f "$ipa" -t ios --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID"
