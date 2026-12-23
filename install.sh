#!/bin/sh
set -eu
repo=leeguooooo/shikigami
dest=${SHIKIGAMI_INSTALL_DIR:-"$HOME/.local/bin"}
version=${SHIKIGAMI_VERSION:-latest}
case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) echo 'Unsupported system' >&2; exit 1 ;;
esac
case "$(uname -m)" in
  arm64|aarch64) arch=arm64 ;;
  x86_64|amd64) arch=x64 ;;
  *) echo 'Unsupported architecture' >&2; exit 1 ;;
esac
file="shikigami-$os-$arch.tar.gz"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
case "$version" in
  latest) set -- ;;
  v[0-9]*) set -- "$version" ;;
  *) echo 'Invalid version' >&2; exit 1 ;;
esac
if ! command -v gh >/dev/null 2>&1 || ! gh release download "$@" -R "$repo" -p "$file" -p "$file.sha256"; then
  path=latest/download
  if [ "$version" != latest ]; then path=download/$version; fi
  for asset in "$file" "$file.sha256"; do
    curl -fsSL "https://github.com/$repo/releases/$path/$asset" -o "$asset"
  done
fi
expected=$(awk 'NR==1{print $1}' "$file.sha256")
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$file")
else
  actual=$(shasum -a 256 "$file")
fi
[ "$expected" = "${actual%% *}" ] || { echo 'Checksum mismatch' >&2; exit 1; }
tar xzf "$file" shikigami
[ -f shikigami ] && [ ! -L shikigami ] || exit 1
if [ "$os" = darwin ]; then codesign --verify shikigami; fi
mkdir -p "$dest"
stage=$(mktemp "$dest/.shikigami.XXXXXXXX")
trap 'rm -rf "$tmp"; rm -f "$stage"' EXIT
install -m 755 shikigami "$stage"
upgrading=0
if [ -x "$dest/shikigami" ]; then upgrading=1; fi
mv -f "$stage" "$dest/shikigami"
if [ "$upgrading" = 1 ] && [ "$os" = darwin ] && [ "${SHIKIGAMI_REFRESH:-1}" = 1 ]; then
  if "$dest/shikigami" --version | awk '$1=="shikigami" {split($2,v,"."); ok=(v[1]+0>0 || v[2]+0>=4)} END {exit !ok}'; then
    SHIKIGAMI_NO_UPDATE_CHECK=1 "$dest/shikigami" lark _refresh ||
      echo 'Installed. Check running services with shikigami lark status and shikigami lark oncall status.' >&2
  fi
fi
if command -v shiki >/dev/null 2>&1 || [ -e "$dest/shiki" ] || [ -L "$dest/shiki" ]; then
  echo 'shiki already exists. Run shikigami.'
else
  ln -s shikigami "$dest/shiki"
fi
echo "Installed $dest/shikigami"
# The skill is how an agent learns that Shikigami is here. Releases before 0.14.6 have none.
if [ "${SHIKIGAMI_INSTALL_SKILL:-1}" != 0 ] && "$dest/shikigami" skill --help </dev/null >/dev/null 2>&1; then
  "$dest/shikigami" skill install </dev/null || echo 'The skill was not installed. Try again: shikigami skill install' >&2
fi
