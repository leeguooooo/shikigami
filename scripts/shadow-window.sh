#!/bin/sh
set -eu
cd "$HOME/.shikigami/preview"
umask 077
end=$(($(date +%s)+259200))
failures=0
while [ "$(date +%s)" -lt "$end" ]; do
  if ./shadow.sh && [ "$(sqlite3 ../state.sqlite 'select count(*) from runs')" = 0 ]; then
    failures=0
    echo "$(date -u +%FT%TZ) ok $(sqlite3 ../state.sqlite 'select count(*) from events')"
  else
    failures=$((failures+1))
    echo "$(date -u +%FT%TZ) error"
    [ "$failures" -lt 3 ] || break
  fi
  sleep 300
done
