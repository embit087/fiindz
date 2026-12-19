. C:\job\kit\kit.ps1
$env:WSL_UTF8 = '1'
wsl --list --quiet 2>&1 | Out-Host
if ((wsl --list --quiet 2>&1 | Out-String) -notmatch 'Ubuntu') { wsl --install -d Ubuntu --no-launch 2>&1 | Out-Host }
$sh = @'
set -e
id me >/dev/null 2>&1 || useradd -m -s /bin/bash me
printf '[user]\ndefault=me\n' > /etc/wsl.conf
cat /etc/os-release | head -2; uname -r
'@
[IO.File]::WriteAllText('C:\mock\wsl1.sh', ($sh -replace "`r", ''))
wsl -d Ubuntu -u root -e sh /mnt/c/mock/wsl1.sh 2>&1 | Out-Host
wsl --terminate Ubuntu
$sh = @'
cd ~; whoami; pwd
command -v node || { V=v26.15.1; curl -fsSL https://nodejs.org/dist/$V/node-$V-linux-x64.tar.gz -o n.tgz; mkdir -p ~/node; tar -xzf n.tgz -C ~/node --strip-components=1; }
grep -q 'node/bin' ~/.profile || echo 'export PATH="$HOME/node/bin:$HOME/.local/bin:$PATH" ANTHROPIC_API_KEY=sk-ant-api03-made-up-key-for-tests-only-0000000000000000000000 ANTHROPIC_BASE_URL=http://127.0.0.1:4598 DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1' >> ~/.profile
. ~/.profile
command -v claude || curl -fsSL https://claude.ai/install.sh | bash
claude --version; node --version
cp /mnt/c/mock/*.mjs ~/; node ~/home.mjs ~ ~/garden ~/garden/api "/home/me/Müller büro"
printf '{"name":"garden","scripts":{"dev":"node server.js"}}' > ~/garden/package.json
printf "require('http').createServer((q,r)=>r.end('garden')).listen(4350,()=>console.log('up'))" > ~/garden/server.js
ls -la ~
'@
[IO.File]::WriteAllText('C:\mock\wsl2.sh', ($sh -replace "`r", ''))
wsl -d Ubuntu -e bash /mnt/c/mock/wsl2.sh 2>&1 | Out-Host
