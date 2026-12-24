#!/bin/sh
# Builds Shikigami for Mac from a commit of main, has Apple notarize it, and with --publish puts it on GitHub, where
# installed apps find it. Apart from the command line's release, which it neither needs nor changes.
#   NOTARY_PROFILE=… sh app/release.sh [--publish]
# The version is that of app/mygo.json, and its notes are in app/CHANGELOG.md; VERSION and NOTES, a file, replace them.
# autorelease.sh runs this after every merge that changes the app. NOTARY_PROFILE is a profile of
# `xcrun notarytool store-credentials`. The key that signs updates is in the login keychain, as shikigami-app-update-key.
# Installed apps accept no other key: without it they can never be updated again.
set -eu
: "${NOTARY_PROFILE:?}"
repo=leeguooooo/shikigami
publish=${1:-}
cd "$(dirname "$0")/.."
git fetch -q origin main
sha=$(git rev-parse HEAD)
if [ "$publish" = --publish ]; then
  git merge-base --is-ancestor "$sha" origin/main || { echo "not on main yet: $sha" >&2; exit 1; }
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# What is committed, and nothing else.
git archive "$sha" app | tar x -C "$work"
cd "$work/app"
if [ -n "${VERSION:-}" ]; then
  plutil -replace version -string "$VERSION" mygo.json
  { printf '## %s\n\n' "$VERSION"; cat "${NOTES:?}"; echo; awk -v v="$VERSION" '/^## /{on=($2==v)} !on && NR>2' CHANGELOG.md; } >"$work/changes.md"
  mv "$work/changes.md" CHANGELOG.md
fi
version=$(plutil -extract version raw -o - mygo.json)
tag=app-v$version
if git ls-remote --exit-code --tags "https://github.com/$repo" "refs/tags/$tag" >/dev/null; then
  echo "$tag is out already: raise the version in app/mygo.json" >&2
  exit 1
fi
awk -v v="$version" '/^## /{on=($2==v);next} on' CHANGELOG.md >"$work/notes.md"
grep -q '[^[:space:]]' "$work/notes.md" || { echo "app/CHANGELOG.md says nothing about $version" >&2; exit 1; }
cat >>"$work/notes.md" <<EOF

### Install or upgrade

\`\`\`sh
curl -fsSL https://github.com/$repo/releases/download/$tag/install.sh | sh
\`\`\`

Or open the .dmg below. From 0.2.0 on, the app updates itself. It needs macOS 13 and [\`shikigami\`](https://github.com/$repo#readme).
EOF
plutil -insert macos.notarize -json "{\"keychainProfile\":\"$NOTARY_PROFILE\"}" mygo.json

MYGO_UPDATER_PRIVATE_KEY=$(security find-generic-password -s shikigami-app-update-key -w)
export MYGO_UPDATER_PRIVATE_KEY
go tool mygo build -platform darwin/universal -sign "Developer ID Application: LI GUO (6ZPXG4KVVS)"
unset MYGO_UPDATER_PRIVATE_KEY

out=build/darwin-universal
app=$out/Shikigami.app
codesign --verify --deep --strict "$app"
xcrun stapler validate -q "$app"
spctl --assess --type execute "$app"
test "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" = "$version"
set --
for f in "$out"/*.dmg "$out"/*.tar.gz "$out"/*.delta "$out"/update-*.json "$out"/install.sh build/SHA256SUMS; do
  [ -f "$f" ] && set -- "$@" "$f"
done
ls -l "$@"
if [ "$publish" != --publish ]; then
  echo "$tag was not published. Without --publish this only tries the build."
  exit 0
fi
# A draft first, so that nobody finds it without its files. The command line keeps the mark of the latest release.
# One that an earlier try left behind goes first. It never was public.
gh api "repos/$repo/releases" -q ".[] | select(.draft and .tag_name == \"$tag\") | .id" | while read -r id; do
  gh api -X DELETE "repos/$repo/releases/$id"
done
gh release create "$tag" -R "$repo" --draft --latest=false --target "$sha" --title "Shikigami for Mac $version" --notes-file "$work/notes.md"
# One by one, and again after a slow network.
for f in "$@"; do
  for try in 1 2 3 4 5; do
    gh release upload "$tag" "$f" -R "$repo" --clobber && break
    [ "$try" -lt 5 ] || { echo "could not upload $f" >&2; exit 1; }
    sleep 30
  done
done
gh release edit "$tag" -R "$repo" --draft=false --latest=false
