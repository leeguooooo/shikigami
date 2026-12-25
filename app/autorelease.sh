#!/bin/sh
# Releases Shikigami for Mac by itself: when a merge to main changed the app and its checks passed, this Mac signs,
# notarizes and publishes it. It runs here and not in CI, so that no key leaves the login keychain.
#   NOTARY_PROFILE=… [ASC_KEY_ID=… ASC_ISSUER_ID=…] sh app/autorelease.sh --install   every 15 minutes from now on, in a checkout of its own
#   sh app/autorelease.sh --uninstall
#   sh app/autorelease.sh --dry-run                    says what it would do
# The version is that of app/mygo.json, or when that is out already the next patch. What it did is in
# ~/Library/Logs/shikigami-autorelease.log; a failure also shows as a notification, and is tried three times.
set -eu
repo=leeguooooo/shikigami
label=com.leeguooooo.shikigami.autorelease
plist=$HOME/Library/LaunchAgents/$label.plist
home="$HOME/Library/Application Support/shikigami-autorelease"
log=$HOME/Library/Logs/shikigami-autorelease.log
say() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }

case "${1:-}" in
--install)
  : "${NOTARY_PROFILE:?}"
  mkdir -p "$home" "$(dirname "$plist")"
  [ -d "$home/repo" ] || git clone -q "https://github.com/$repo.git" "$home/repo"
  # Always the script of main, and only once main is there in full.
  run="cd '$home/repo' && git fetch -q --tags origin main && git checkout -q --detach origin/main && { sh app/autorelease.sh; git fetch -q --tags origin; exec sh app/phone/autorelease.sh; }"
  rm -f "$plist"
  plutil -create xml1 "$plist"
  plutil -insert Label -string "$label" "$plist"
  plutil -insert ProgramArguments -array "$plist"
  for a in /bin/sh -c "$run"; do plutil -insert ProgramArguments -string "$a" -append "$plist"; done
  plutil -insert EnvironmentVariables -dictionary "$plist"
  plutil -insert EnvironmentVariables.PATH -string "$PATH" "$plist"
  plutil -insert EnvironmentVariables.NOTARY_PROFILE -string "$NOTARY_PROFILE" "$plist"
  # For TestFlight, when they are given (app/phone/autorelease.sh).
  for k in ASC_KEY_ID ASC_ISSUER_ID; do
    eval "v=\${$k:-}"
    [ -z "$v" ] || plutil -insert "EnvironmentVariables.$k" -string "$v" "$plist"
  done
  plutil -insert StartInterval -integer 900 "$plist"
  plutil -insert RunAtLoad -bool true "$plist"
  plutil -insert ProcessType -string Background "$plist"
  plutil -insert StandardOutPath -string "$log" "$plist"
  plutil -insert StandardErrorPath -string "$log" "$plist"
  launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$plist"
  echo "Releases by itself from now on. Log: $log"
  exit 0 ;;
--uninstall)
  launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
  rm -f "$plist"
  echo "Does not release any more. Its checkout stays in $home"
  exit 0 ;;
--dry-run) dry=1 ;;
'') dry= ;;
*) echo "unknown: $1" >&2; exit 2 ;;
esac

cd "$(dirname "$0")/.."
# The newest commit of main that the app is built from, not the newest at all.
sha=$(git log -1 --first-parent --format=%H origin/main -- app)
last=$(git tag -l 'app-v*' --sort=-v:refname | head -1)
version=$(git show "$sha:app/mygo.json" | plutil -extract version raw -o - -)
if [ -n "$last" ]; then
  # Not for the iPhone's app, texts about the app, tests, or scripts such as this one.
  if git merge-base --is-ancestor "$sha" "$last" || git diff --quiet "$last" "$sha" -- app ':!app/phone' ':!app/*.md' ':!app/*.sh' ':(exclude,glob)app/**/*_test.go' ':!app/e2e.go'; then
    [ -z "$dry" ] || say "nothing new since $last"
    exit 0
  fi
fi
notes=
# The titles of the merged pull requests after a commit.
titles() {
  git log --first-parent --reverse --format='%x00%s%x01%b' "$1..$sha" -- app ':!app/phone' ':!app/*.md' ':!app/*.sh' |
    perl -0 -ne 'chomp; next unless /\S/; my ($s, $b) = split /\x01/, $_, 2; my ($t) = ($s =~ /^Merge pull request/ && ($b // "") =~ /(\S[^\n]*)/) ? $1 : $s; print "- $t\n"'
}
if git rev-parse -q --verify "refs/tags/app-v$version" >/dev/null; then
  v=${last#app-v}
  version=${v%.*}.$((${v##*.} + 1))
  mkdir -p "$home"
  notes=$home/notes.md
  titles "$last" >"$notes"
else
  # Written by hand, with what was merged after that.
  written=$(git log -1 --first-parent --format=%H -G'"version"' "$sha" -- app/mygo.json)
  more=$(titles "$written")
  if [ -n "$more" ]; then
    mkdir -p "$home"
    notes=$home/notes.md
    git show "$sha:app/CHANGELOG.md" | awk -v v="$version" '/^## /{on=($2==v);next} on && NF' >"$notes"
    printf '%s\n' "$more" >>"$notes"
  fi
fi

checks=$(gh api "repos/$repo/commits/$sha/check-runs?check_name=app" -q '[.check_runs[] | .conclusion // "pending"] | first // "none"')
if [ "$checks" != success ]; then
  say "$version waits: the checks of ${sha%"${sha#???????}"} say $checks"
  exit 0
fi
if [ -n "$dry" ]; then
  say "would release $version from ${sha%"${sha#???????}"}"
  [ -z "$notes" ] || cat "$notes"
  exit 0
fi

mkdir -p "$home"
tried=$home/tried
n=$(awk -v s="$sha" '$1==s{print $2}' "$tried" 2>/dev/null || true)
[ "${n:-0}" -lt 3 ] || exit 0
echo "$sha $((${n:-0} + 1))" >"$tried"
say "releasing $version from $sha"
git checkout -q --detach "$sha"
if [ -n "$notes" ]; then export VERSION="$version" NOTES="$notes"; fi
if GOFLAGS=-p=3 nice sh app/release.sh --publish; then
  rm -f "$tried"
  say "released $version"
else
  say "could not release $version"
  osascript -e "display notification \"See ~/Library/Logs/shikigami-autorelease.log\" with title \"Shikigami for Mac $version was not released\"" || true
  exit 1
fi
