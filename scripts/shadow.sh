#!/bin/sh
set -eu
# Only the pinned self-test task. This script never enables execution.
cd "$HOME/.shikigami/preview"
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:/usr/bin:/bin"
export SHIKIGAMI_HOME="$HOME/.shikigami"
jq -e '.shadow==true and (.testTasks|length)==1 and .worker==null and .executor==null and .groups==null' ../config.json >/dev/null
exec bun src/cli.ts once
