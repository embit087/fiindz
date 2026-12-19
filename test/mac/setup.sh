#!/bin/bash
# The tests of the panel need a Mac that is thrown away afterwards, such as a macOS machine of GitHub. What a person allows
# there by hand, in System Settings, is written down here: that the tests may press keys and ask Terminal, and, with
# `setup.sh panel`, that the panel may move tabs.
set -euo pipefail
[ "${CI:-}" = true ] || { echo 'this changes the permissions of the Mac it runs on; it is for a machine that is thrown away' >&2; exit 1; }
now=$(date +%s); terminal="X'fade0c000000003000000001000000060000000200000012636f6d2e6170706c652e5465726d696e616c000000000003'"
allow() { # <service> <who> <0: an app, 1: a path> <what for> <its signature>
  local row="INSERT OR REPLACE INTO access VALUES('$1','$2',$3,2,3,1,NULL,NULL,$([ "$4" = UNUSED ] && echo NULL || echo 0),'$4',$5,0,$now,NULL,NULL,'UNUSED',$now);"
  sudo sqlite3 '/Library/Application Support/com.apple.TCC/TCC.db' "$row"; sqlite3 "$HOME/Library/Application Support/com.apple.TCC/TCC.db" "$row"
}
if [ "${1:-}" = panel ]; then
  allow kTCCServiceAccessibility com.hochienwu.terminal-panel 0 UNUSED NULL
  launchctl kickstart -k "gui/$(id -u)/com.hochienwu.terminal-panel"; exit 0
fi
for who in /opt/hca/hosted-compute-agent /bin/bash /usr/bin/osascript "$(node -p process.execPath)"; do
  allow kTCCServiceAppleEvents "$who" 1 com.apple.Terminal "$terminal"; allow kTCCServiceAccessibility "$who" 1 UNUSED NULL
done
npm install -g @anthropic-ai/claude-code
sw_vers; claude --version
