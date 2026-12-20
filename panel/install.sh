#!/bin/bash
# fiindz --panel on|off   (called with: on|off <node> <fiindz.mjs>)
# on:  build Panel.swift into ~/Applications/Fiindz Panel.app, start it now and at every login
# off: stop it and remove the app and its login item
set -euo pipefail
how=$1 script=${3:-}
# the Homebrew link, not the versioned folder that an upgrade removes; but not one that works in this shell only, as those of fnm and asdf
node=$(command -v node || true)
case $node in *fnm_multishells*) node=;; esac
[ -n "$node" ] && env -i HOME="$HOME" PATH=/usr/bin:/bin "$node" -e 0 2>/dev/null || node=${2:-}
xml() { printf %s "$1" | sed 's/&/\&amp;/g; s/</\&lt;/g'; } # a folder can be called R&D
here=$(cd "$(dirname "$0")" && pwd)
app="$HOME/Applications/Fiindz Panel.app" label=com.hochienwu.terminal-panel
plist="$HOME/Library/LaunchAgents/$label.plist" domain="gui/$(id -u)"

# stops what runs this app now, also when it was installed under another label
stop() {
  for f in "$HOME/Library/LaunchAgents"/*.plist; do
    grep -qsF "$app/Contents/MacOS/" "$f" || continue
    launchctl bootout "$domain/$(basename "$f" .plist)" 2>/dev/null || true
    rm -f "$f"
  done
}
if [ "$how" = off ]; then
  stop; rm -rf "$app"
  echo "panel removed; Option+F is free again"
  exit 0
fi

command -v swiftc >/dev/null || { echo 'the panel is built on this Mac and needs the Xcode command line tools: xcode-select --install' >&2; exit 1; }
build=$(mktemp -d); trap 'rm -rf "$build"' EXIT
mkdir -p "$build/Fiindz Panel.app/Contents/MacOS"
made=$(/usr/bin/shasum -a 256 "$here/Panel.swift" | cut -c1-16) # fiindz --doctor compares it: an update of fiindz does not change the panel
new="$build/Fiindz Panel.app"
swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos14.0" "$here/Panel.swift" -o "$new/Contents/MacOS/FiindzPanel"
cat > "$new/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$label</string>
  <key>CFBundleName</key><string>Fiindz Panel</string>
  <key>CFBundleExecutable</key><string>FiindzPanel</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>NSHumanReadableCopyright</key><string>Copyright 2026 Hochien Wu</string>
  <key>LSUIElement</key><true/>
  <key>NSAppleEventsUsageDescription</key><string>Fiindz lists your Terminal tabs, switches to the one you choose and moves tabs into their own window.</string>
  <key>FiindzMade</key><string>$made</string>
  <key>FiindzNode</key><string>$(xml "$node")</string>
  <key>FiindzScript</key><string>$(xml "$script")</string>
</dict></plist>
P
# macOS ties permissions (Terminal, Accessibility) to the signature. A certificate made here, once, keeps them across
# builds. It lives in its own keychain, so nothing asks for the login password; that keychain is on the search list only
# while codesign runs. Nobody trusts the certificate. But a program that runs as you can use it too, and then has the permissions of the panel.
keys="$HOME/Library/Application Support/fiindz/signing" chain="$HOME/Library/Application Support/fiindz/signing/fiindz.keychain-db"
if [ ! -f "$chain" ] || [ ! -f "$keys/id" ]; then
  rm -rf "$keys"; mkdir -p "$keys"; chmod 700 "$keys"; umask 077
  openssl=/usr/bin/openssl; $openssl rand -hex 24 > "$keys/pass"
  printf '[req]\ndistinguished_name=d\nx509_extensions=e\nprompt=no\n[d]\nCN=Fiindz local signing\n[e]\nbasicConstraints=critical,CA:false\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=critical,codeSigning\n' > "$build/c.cnf"
  $openssl req -x509 -newkey rsa:2048 -nodes -days 7300 -keyout "$build/k.pem" -out "$build/c.pem" -config "$build/c.cnf" 2>/dev/null
  $openssl pkcs12 -export -inkey "$build/k.pem" -in "$build/c.pem" -out "$build/i.p12" -passout file:"$keys/pass"
  security create-keychain -p "$(cat "$keys/pass")" "$chain"
  security import "$build/i.p12" -k "$chain" -P "$(cat "$keys/pass")" -T /usr/bin/codesign >/dev/null
  security set-key-partition-list -S apple-tool:,apple: -s -k "$(cat "$keys/pass")" "$chain" >/dev/null 2>&1
  $openssl x509 -in "$build/c.pem" -noout -fingerprint -sha1 | sed 's/.*=//; s/://g' > "$keys/id"
  for service in AppleEvents Accessibility; do tccutil reset $service "$label" >/dev/null 2>&1 || true; done
fi
security unlock-keychain -p "$(cat "$keys/pass")" "$chain"
lists=(); while IFS= read -r l; do l="${l#*\"}"; lists+=("${l%\"*}"); done < <(security list-keychains -d user)
trap 'security list-keychains -d user -s ${lists[@]+"${lists[@]}"}; rm -rf "$build"' EXIT
security list-keychains -d user -s ${lists[@]+"${lists[@]}"} "$chain"
codesign --force --sign "$(cat "$keys/id")" "$new" 2>/dev/null
security list-keychains -d user -s ${lists[@]+"${lists[@]}"}

mkdir -p "$HOME/Applications" "$(dirname "$plist")"
stop # only now that the new one is ready
rm -rf "$app"; mv "$new" "$app"
cat > "$plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array><string>$(xml "$app")/Contents/MacOS/FiindzPanel</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardErrorPath</key><string>$(xml "$HOME")/Library/Logs/fiindz-panel.log</string>
</dict></plist>
P
for i in {1..20}; do launchctl bootstrap "$domain" "$plist" 2>/dev/null && break; [ $i = 20 ] && launchctl bootstrap "$domain" "$plist"; sleep .5; done # the one before can still be ending
echo "panel on: press Option+F in any Terminal tab"
