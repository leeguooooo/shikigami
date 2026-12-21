#!/bin/sh
set -eu
umask 077
cd "$HOME/.shikigami/preview"
label=com.leeguooooo.shikigami.shadow
domain=gui/$(id -u)
if launchctl print "$domain/$label" >/dev/null 2>&1; then
  echo "shadow job already registered" >&2
  exit 1
fi
cat >shadow.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>$label</string>
<key>ProgramArguments</key><array><string>$PWD/shadow-window.sh</string></array>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><false/>
<key>StandardOutPath</key><string>$PWD/shadow.log</string>
<key>StandardErrorPath</key><string>$PWD/shadow.err</string>
</dict></plist>
PLIST
plutil -lint shadow.plist
launchctl bootstrap "$domain" "$PWD/shadow.plist"
