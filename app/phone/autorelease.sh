#!/bin/sh
# Sends the iPhone app to TestFlight by itself, after app/autorelease.sh and with its schedule, log and checkout. It goes
# out when main changed what the phone shows, and carries the version of the newest Mac app, so that both say the same.
#   sh app/phone/autorelease.sh [--dry-run]
# Without ASC_KEY_ID and ASC_ISSUER_ID (testflight.sh) it does nothing.
set -eu
home="$HOME/Library/Application Support/shikigami-autorelease"
sent=$home/phone-sent
tried=$home/phone-tried
say() { echo "$(date '+%Y-%m-%d %H:%M:%S') iPhone: $*"; }
dry=
[ "${1:-}" != --dry-run ] || dry=1
[ -n "${ASC_KEY_ID:-}" ] && [ -n "${ASC_ISSUER_ID:-}" ] || exit 0
cd "$(dirname "$0")/../.."
# What only the Mac app is built from, texts about the app, tests and scripts do not count.
sha=$(git log -1 --first-parent --format=%H origin/main -- app ':(exclude,glob)app/*.go' ':!app/mygo.json' ':(exclude,glob)app/*.md' ':(exclude,glob)app/**/*_test.go' ':(exclude,glob)app/**/*.sh' ':!app/internal')
if [ -s "$sent" ] && git merge-base --is-ancestor "$sha" "$(cat "$sent")"; then
  [ -z "$dry" ] || say "nothing new since $(cut -c1-7 "$sent")"
  exit 0
fi
last=$(git tag -l 'app-v*' --sort=-v:refname | head -1)
short=$(echo "$sha" | cut -c1-7)
# The Mac's app first: the phone talks to it, and takes its version.
if ! git merge-base --is-ancestor "$sha" "$last" && ! git diff --quiet "$last" "$sha" -- app ':!app/phone' ':!app/*.md' ':!app/*.sh' ':(exclude,glob)app/**/*_test.go' ':!app/e2e.go'; then
  say "$short waits for the Mac app"
  exit 0
fi
checks=$(gh api "repos/leeguooooo/shikigami/commits/$sha/check-runs?check_name=app" -q '[.check_runs[] | .conclusion // "pending"] | first // "none"')
if [ "$checks" != success ]; then
  say "$short waits: its checks say $checks"
  exit 0
fi
version=${last#app-v}
if [ -n "$dry" ]; then say "would send $version from $short"; exit 0; fi
mkdir -p "$home"
n=$(awk -v s="$sha" '$1==s{print $2}' "$tried" 2>/dev/null || true)
[ "${n:-0}" -lt 3 ] || exit 0
echo "$sha $((${n:-0} + 1))" >"$tried"
say "sending $version from $short"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git archive "$sha" app | tar x -C "$work"
plutil -replace version -string "$version" "$work/app/phone/mygo.json"
if GOFLAGS=-p=3 nice sh "$work/app/phone/testflight.sh" --upload; then
  echo "$sha" >"$sent"
  rm -f "$tried"
  say "sent $version"
else
  say "could not send $version"
  osascript -e "display notification \"See ~/Library/Logs/shikigami-autorelease.log\" with title \"Shikigami for iPhone $version was not sent to TestFlight\"" || true
  exit 1
fi
