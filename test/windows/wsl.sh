#!/bin/bash
# First as root, with the word user: makes the user me. Then as me, with this folder as Linux sees it: everything else.
set -e
if [ "$1" = user ]; then
  id me > /dev/null 2>&1 || useradd -m -s /bin/bash me
  printf '[user]\ndefault=me\n' > /etc/wsl.conf; exit
fi
cd ~
if [ ! -x ~/node/bin/node ]; then
  V=$(curl -fsSL https://nodejs.org/dist/index.tab | awk -F'\t' '$10 != "-" && NR > 1 { print $1; exit }') # the newest LTS
  mkdir -p ~/node; curl -fsSL "https://nodejs.org/dist/$V/node-$V-linux-$(uname -m | sed 's/x86_64/x64/; s/aarch64/arm64/').tar.gz" | tar -xz -C ~/node --strip-components=1
fi
cat > ~/.profile <<'END'
export PATH="$HOME/.local/bin:$HOME/node/bin:$PATH" DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
export ANTHROPIC_API_KEY=sk-ant-api03-made-up-key-for-tests-only-0000000000000000000000 ANTHROPIC_BASE_URL=http://127.0.0.1:4598
[ -f ~/.bashrc ] && . ~/.bashrc
END
. ~/.profile
[ -x ~/.local/bin/claude ] || curl -fsSL https://claude.ai/install.sh | bash
mkdir -p ~/garden ~/Müller\ büro ~/.claude; tr -d '\r' < "$1/api.mjs" > ~/api.mjs
echo '{"name":"garden","scripts":{"dev":"node server.js"}}' > ~/garden/package.json
echo "require('http').createServer((q, r) => r.end('garden')).listen(4350, () => console.log('up'))" > ~/garden/server.js
echo '{"theme":"dark","skipDangerousModePermissionPrompt":true}' > ~/.claude/settings.json
node -e '
const fs = require("fs"), f = process.env.HOME + "/.claude.json", was = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}, yes = { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true, allowedTools: [] };
fs.writeFileSync(f, JSON.stringify({ ...was, hasCompletedOnboarding: true, lastOnboardingVersion: "99.0.0", theme: "dark", numStartups: 5, customApiKeyResponses: { approved: [process.env.ANTHROPIC_API_KEY.slice(-20)], rejected: [] }, projects: Object.fromEntries(["", "/garden", "/Müller büro"].map((d) => [process.env.HOME + d, yes])) }));'
echo "$(. /etc/os-release; echo "$PRETTY_NAME"), Node $(node --version), Claude Code $(claude --version)"
