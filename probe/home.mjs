// Prepares a made-up home for Claude Code: no sign-in, no questions at the start. node home.mjs <home> <project>…
import fs from 'node:fs'; import path from 'node:path';
const [home, ...projects] = process.argv.slice(2);
const key = 'sk-ant-api03-made-up-key-for-tests-only-0000000000000000000000';
const projs = {};
for (const p of projects) { fs.mkdirSync(p, { recursive: true }); for (const k of new Set([p, p.replaceAll('\\', '/')])) projs[k] = { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true, allowedTools: [] }; }
fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
fs.writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, lastOnboardingVersion: '99.0.0', theme: 'dark', numStartups: 5, bypassPermissionsModeAccepted: true, customApiKeyResponses: { approved: [key.slice(-20)], rejected: [] }, projects: projs }, null, 1));
fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ theme: 'dark', skipDangerousModePermissionPrompt: true }));
