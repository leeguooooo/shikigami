#!/bin/sh
set -eu
# The same order as src/i18n.ts: SHIKIGAMI_LANG, OCS_LANG, the locale, the system language of a Mac, English.
lang=${SHIKIGAMI_LANG:-${OCS_LANG:-${LC_ALL:-${LC_MESSAGES:-}}}}
case "$lang" in ''|C|C.*|POSIX)
  lang=${LANG:-}
  case "$lang" in ''|C|C.*|POSIX|en|en[_.-]*)
    lang=en
    if [ "$(uname -s)" = Darwin ]; then lang=$(defaults read -g AppleLanguages 2>/dev/null | sed -n '2s/[^A-Za-z]*\([A-Za-z]*\).*/\1/p') || lang=en; fi ;;
  esac ;;
esac
# say <English> <Chinese> <Japanese> <Spanish>
say() {
  case "$lang" in
    zh|zh[_.-]*) echo "$2" ;;
    ja|ja[_.-]*) echo "$3" ;;
    es|es[_.-]*) echo "$4" ;;
    *) echo "$1" ;;
  esac
}
repo=leeguooooo/shikigami
dest=${SHIKIGAMI_INSTALL_DIR:-"$HOME/.local/bin"}
version=${SHIKIGAMI_VERSION:-latest}
case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) say 'Unsupported system' '不支持这个系统' 'このシステムには対応していません' 'Sistema no compatible' >&2; exit 1 ;;
esac
case "$(uname -m)" in
  arm64|aarch64) arch=arm64 ;;
  x86_64|amd64) arch=x64 ;;
  *) say 'Unsupported architecture' '不支持这种处理器' 'このプロセッサには対応していません' 'Arquitectura no compatible' >&2; exit 1 ;;
esac
file="shikigami-$os-$arch.tar.gz"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
case "$version" in
  latest) set -- ;;
  v[0-9]*) set -- "$version" ;;
  *) say 'Invalid version' '版本号不对' 'バージョンの指定が正しくありません' 'Versión no válida' >&2; exit 1 ;;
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
[ "$expected" = "${actual%% *}" ] || { say 'Checksum mismatch' '校验和对不上，没有安装' 'チェックサムが一致しないため、インストールを中止しました' 'La suma de verificación no coincide; no se instaló' >&2; exit 1; }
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
      say 'Installed. Check running services with shikigami lark status and shikigami lark oncall status.' \
        '已安装。用 shikigami lark status 和 shikigami lark oncall status 看看服务是否正常。' \
        'インストールしました。shikigami lark status と shikigami lark oncall status でサービスの状態を確認してください。' \
        'Instalado. Comprueba los servicios con shikigami lark status y shikigami lark oncall status.' >&2
  fi
fi
if command -v shiki >/dev/null 2>&1 || [ -e "$dest/shiki" ] || [ -L "$dest/shiki" ]; then
  say 'shiki already exists. Run shikigami.' '已经有 shiki 这个命令，请用 shikigami。' 'shiki という名前のコマンドがすでにあります。shikigami を使ってください。' 'Ya existe un comando shiki. Usa shikigami.'
else
  ln -s shikigami "$dest/shiki"
fi
say "Installed $dest/shikigami" "已安装到 $dest/shikigami" "インストールしました: $dest/shikigami" "Instalado en $dest/shikigami"
# The skill is how an agent learns that Shikigami is here. Releases before 0.14.6 have none.
if [ "${SHIKIGAMI_INSTALL_SKILL:-1}" != 0 ] && "$dest/shikigami" skill --help </dev/null >/dev/null 2>&1; then
  "$dest/shikigami" skill install </dev/null ||
    say 'The skill was not installed. Try again: shikigami skill install' 'skill 没装上，请再试：shikigami skill install' \
      'スキルをインストールできませんでした。もう一度お試しください: shikigami skill install' 'No se instaló la skill. Inténtalo de nuevo: shikigami skill install' >&2
fi
