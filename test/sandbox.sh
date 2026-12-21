#!/bin/sh
# Use a temporary HOME with no accounts, credentials or actual model CLI.
set -eu
[ "$(uname)" = Darwin ] || exit 0
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME=$(cd "$tmp" && pwd -P)
umask 077
for file in .codex/auth.json .ssh/config .lark-cli/config.json .config/gh/hosts.yml .shikigami/config.json .claude/.credentials.json .docker/config.json; do
 mkdir -p "$HOME/$(dirname "$file")"
 echo fixture > "$HOME/$file"
done
git init -b main -q "$HOME/source"
git -C "$HOME/source" -c user.name=fixture -c user.email=test@example.invalid commit --allow-empty -qm fixture
cat >"$HOME/fixture" <<'HOST'
#!/bin/sh
test -d .git || exit 2
for last do :; done
case "$last" in
  "Connectivity check only."*) echo "${last##* }"; exit 0;;
esac
if [ "$last" = "readonly" ]; then
 if (echo denied > must-not-write) 2>/dev/null; then exit 3; fi
 echo ok > "$HOME/allowed"
 echo "read-only"
 exit 0
fi
echo running >> count
echo '{"kind":"query","status":"done","summary":"verified","evidence":{"cause":"fixture","source":"count","conclusion":"ok"}}'
HOST
chmod +x "$HOME/fixture"
jq -n --arg ocs "$1" --arg path "$PATH" --arg fake "$HOME/fixture" --arg project "$HOME/source" --arg git "$(command -v git)" '{ocs:$ocs,git:$git,path:$path,hosts:{pi:$fake},via:"headless",projects:[$project]}' > "$HOME/.shikigami-worker.json"
worker="$root/scripts/worker.ts"
"$worker" capabilities pi | jq -e '.isolated and (.denied|length)==8 and (.ready|not)'
"$worker" check-model pi | jq -e '.state=="pending" or .state=="verified"'
n=0
until "$worker" check-model pi | jq -e '.state=="verified"'; do
 n=$((n+1)); [ "$n" -lt 12 ] || exit 1; sleep 0.2
done
"$worker" capabilities pi | jq -e '.ready'
id=$(uuidgen | tr A-Z a-z)
"$worker" spawn "$HOME/source" --host pi --run-id "$id" -- fixture | jq -e '.id!=null'
n=0
until "$worker" result "$id" | jq -e '.state=="ended" and .residual==false and (.reply|fromjson|.summary)=="verified"';do
 n=$((n+1)); [ "$n" -lt 12 ] || exit 1; sleep 0.2
done
test "$(cat "$HOME/.shikigami/sandbox/$id/count")" = running

query=$(uuidgen | tr A-Z a-z)
"$worker" spawn "$HOME/source" --host pi --run-id "$query" --read-only -- readonly | jq -e '.id!=null'
n=0
until "$worker" result "$query" | jq -e '.state=="ended" and .residual==false and .reply=="read-only"';do
 n=$((n+1)); [ "$n" -lt 12 ] || exit 1; sleep 0.2
done
test ! -e "$HOME/.shikigami/sandbox/$query/must-not-write"
test "$(cat "$HOME/.shikigami/sandbox/.homes/$query/allowed")" = ok
