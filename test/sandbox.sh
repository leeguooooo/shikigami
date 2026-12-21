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
  *"emergency-stop-fixture"*) echo active > "$HOME/started"; sleep 60; exit 0;;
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

if [ -n "${2:-}" ]; then
  export SHIKIGAMI_HOME="$HOME/controller"
  mkdir "$SHIKIGAMI_HOME"
  cat >"$HOME/lark" <<'LARK'
#!/bin/sh
case "$1" in
 auth) echo '{"identities":{"user":{"openId":"owner","status":"ready"}}}';;
 task) echo '{"ok":true,"identity":"user","data":{"task":{"guid":"T","members":[{"type":"user","role":"assignee","id":"owner"}],"summary":"[Shikigami] emergency-stop-fixture","status":"todo"}}}';;
 api) jq -n --arg content "/start $(sqlite3 "$SHIKIGAMI_HOME/state.sqlite" 'select substr(digest,1,16) from tasks') query" '{ok:true,identity:"user",data:{items:[{id:"comment",content:$content,creator:{type:"user",id:"owner"}}]}}';;
 *) exit 1;;
esac
LARK
  chmod +x "$HOME/lark"
  jq -n --arg worker "$worker" --arg lark "$HOME/lark" --arg project "$HOME/source" '{owner:"owner",worker:$worker,lark:$lark,host:"pi",shadow:true,testTasks:["T"],rules:[{match:"fixture",project:$project}]}' > "$SHIKIGAMI_HOME/config.json"
  "$2" pause
  "$2" once
  "$2" status |jq -e '.paused and (.running|length)==0 and .tasks[0].state=="queued"'
  "$2" resume
  "$2" once
  run=$("$2" runs |jq -er '.[0].id')
  n=0
  until [ -e "$HOME/.shikigami/sandbox/.homes/$run/started" ]; do
    n=$((n+1)); [ "$n" -lt 25 ] || exit 1; sleep 0.2
  done
  mv "$HOME/lark" "$HOME/lark.offline"
  "$2" stop-all |jq -e '.unverified==[]'
  "$2" status |jq -e '.paused and (.running|length)==0'
  mv "$HOME/lark.offline" "$HOME/lark"
  "$2" once
  "$2" runs |jq -e 'length==1 and .[0].state=="cancelled"'
  "$worker" result "$run" |jq -e '.residual==false and .state=="cancelled"'
fi
