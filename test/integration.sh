#!/bin/sh
set -eu
# Two real compiled CLIs with a disposable host, without login or network access.
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export PATH="$tmp:$PATH" OCS_HOME="$tmp/home" OCS_NO_UPDATE_CHECK=1
ln -s "$1" "$tmp/ocs"
ln -s "$2" "$tmp/shikigami"
ocs lark list --json | jq -e 'length==0'
cat >"$tmp/codex" <<'SH'
#!/bin/sh
echo ok >> launches
echo '{"type":"item.completed","item":{"type":"agent_message","text":"done"}}'
SH
chmod +x "$tmp/codex"
ocs spawn "$tmp" --run-id demo --host codex -- "test" |jq -e '.id=="demo"'
ocs spawn "$tmp" --run-id demo --host codex -- "test" |jq -e '.id=="demo"'
n=0
until ocs result demo | jq -e '.reply=="done" and .state=="ended" and .residual==false';do
  n=$((n+1)); [ "$n" -lt 20 ] || exit 1; sleep 0.2
done
[ "$(cat "$tmp/launches")" = ok ]
