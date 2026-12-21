#!/bin/sh
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
export PATH="$tmp:$PATH" SHIKIGAMI_INSTALL_DIR="$tmp/bin" SOURCE="$tmp"
cp "$1" shikigami
tar czf fixture.tar.gz shikigami
cat >gh <<'SH'
#!/bin/sh
set -eu
while [ "$1" != "-p" ]; do shift; done
cp "$SOURCE/fixture.tar.gz" "$2"
shasum -a 256 "$2" > "$2.sha256"
if [ -f "$SOURCE/corrupt" ]; then echo bad >> "$2"; fi
SH
chmod +x gh
sh "$root/install.sh"
"$tmp/bin/shiki" help
rm "$tmp/bin/shiki"
printf '#!/bin/sh\necho occupied\n' > shiki
chmod +x shiki
sh "$root/install.sh"
[ ! -e "$tmp/bin/shiki" ]
touch corrupt
if sh "$root/install.sh"; then exit 1; fi
"$tmp/bin/shikigami" help
