#!/bin/sh
# Pass absolute paths to the old OCS (v0.9.43) and the new Shikigami binary.
set -eu
umask 077
work=$(mktemp -d)
export HOME=$(cd "$work" && pwd -P)
export OCS_HOME="$HOME/custom home"
export OCS_NO_UPDATE_CHECK=1 OCS_LARK_SERVICE=off
export SHIKIGAMI_LEGACY_OCS="$1" OCS_LARK_CLI="$HOME/lark-cli" PATH="$HOME:$PATH"
old="$1"
new="$2"
cleanup(){
  "$new" lark stop >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
printf '#!/bin/sh\necho "{}"\n' >"$OCS_LARK_CLI"
printf '#!/bin/sh\nexit 113\n' >"$HOME/launchctl"
printf '#!/bin/sh\nexit 0\n' >"$HOME/systemctl"
chmod +x "$OCS_LARK_CLI" "$HOME/launchctl" "$HOME/systemctl"
"$old" lark autostart on
mkdir -p "$OCS_HOME/lark"
printf '%s\n' '{"v":1,"watches":[],"handled":["om_123456789"],"party":{"members":[],"cursors":{"oc_demo":123}}}' >"$OCS_HOME/lark/state.json"
"$old" lark start --interval 31
record="$OCS_HOME/lark/poller.json"
original=$(jq -r .pid "$record")
"$new" lark migrate --dry-run |jq -e '.status=="planned" and .autostart and .interval==31'
test "$(jq -r .pid "$record")" = "$original"
"$new" lark migrate --json |jq -e '.status=="migrated" and .autostart and .pid>1'
replacement=$(jq -r .pid "$record")
test "$replacement" != "$original"
test "$(cat "$record.lock")" = "$replacement"
# The legacy process may retain an idle timer after releasing ownership.
limit=0
while kill -0 "$original" 2>/dev/null;do
 limit=$((limit+1)); [ "$limit" -lt 45 ] || exit 1; sleep 1
done
"$new" lark migrate --json |jq -e '.status=="already-running"'
test "$(jq -r .pid "$record")" = "$replacement"
jq -e '.interval==31' "$record"
jq -e '(.handled|index("om_123456789"))!=null and .party.cursors.oc_demo==123' "$OCS_HOME/lark/state.json"
"$new" lark status --json |jq -e '.autostart=="on"'
"$old" lark status --json |jq -e '.autostart=="off"'
