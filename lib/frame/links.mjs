// Sharing by link, for someone without an account. The frame is locked on the computer of the person who shares it; the key is the
// part of the link after the #, which is never sent to a server. So the server keeps bytes it cannot read, for a while, and what
// came back: whether it worked for the next person and which parts of their setup were different. That is what makes a frame better
// with every use.
import { randomBytes } from 'node:crypto';
import { call, Gone, place } from './account.mjs';
import { b64, lock, sha, un64, unlock } from './keys.mjs';
import { packed, unpacked } from './pack.mjs';
import { LIMIT } from './server.mjs';
import { safeLine } from './text.mjs';

const seal = (text, key) => lock(packed(text), key, ['link']),
  hex = (s) => sha(s).toString('hex'),
  BYTES = 'application/octet-stream';
export const LINK = /^(https?:\/\/[^\s#?]+)(\/p\/[\w-]{22})#([\w-]{43})$/;
const open = (link) => {
  const m = LINK.exec(String(link).trim());
  if (!m) throw new Error('this is not the link of a frame: it ends with # and 43 letters, and a chat may have cut that off');
  return { address: place(m[1]).address, path: m[2], key: un64(m[3]) };
};
const gone = (e) => {
  throw e instanceof Gone ? new Error('that link is gone: it works for 30 days, or the person took it back') : e;
};

// → { link, owner }: the owner word takes it back, so it stays on this computer
export async function share(text, server, token) {
  const key = randomBytes(32),
    owner = b64(randomBytes(24)),
    body = seal(text, key),
    { address } = place(server);
  if (body.length > LIMIT.frame)
    throw new Error(
      `it is too big to share: ${Math.ceil(body.length / 1048576)} MB, at most ${LIMIT.frame >> 20}. Leave the data out, or share a smaller file`,
    );
  const { id } = await call(address, 'POST', '/p', { bytes: body, token, headers: { 'x-owner': hex(owner) } });
  return { link: `${address}/p/${id}#${b64(key)}`, owner };
}
export async function fetchPack(link) {
  const { address, path, key } = open(link),
    body = await call(address, 'GET', path, { accept: BYTES }).catch(gone);
  let b;
  try {
    b = unlock(body, key, ['link']);
  } catch {
    throw new Error('the link does not fit what is there: a part of it is missing or changed');
  }
  return unpacked(b);
}
export async function takeBack(link, owner) {
  const { address, path } = open(link);
  await call(address, 'DELETE', path, { headers: { 'x-owner': owner } }).catch(gone);
}

// What goes back after a try: { ok, not: ['rules CLAUDE.md', …] the parts of the setup that were different }. No names, no text, no code.
export async function tell(link, { ok, not }) {
  const { address, path, key } = open(link);
  await call(address, 'POST', `${path}/r`, {
    bytes: seal(JSON.stringify({ ok: !!ok, not: not.slice(0, 40).map((n) => String(n).slice(0, 80)) }), key),
  }).catch(gone);
}
export async function heard(link) {
  const { address, path, key } = open(link),
    { opened, words } = await call(address, 'GET', `${path}/r`).catch(gone),
    said = [];
  for (const w of Array.isArray(words) ? words : [])
    try {
      const d = JSON.parse(unpacked(unlock(un64(w), key, ['link'])));
      if (typeof d.ok === 'boolean' && Array.isArray(d.not)) said.push({ ok: d.ok, not: d.not.slice(0, 40).map((n) => safeLine(n, 80)) });
    } catch {
      /* not written with this key */
    }
  return { opened: Math.max(0, Math.round(+opened) || 0), said, ...learn(said) };
}
// Which difference goes with a different result: a part that was different for those where it failed and not for those where it
// worked. It takes both kinds to say that, so one failure alone says nothing yet.
export function learn(said) {
  const good = said.filter((s) => s.ok),
    bad = said.filter((s) => !s.ok),
    part = (l, n) => (l.length ? l.filter((s) => s.not.includes(n)).length / l.length : 0),
    names = [...new Set(said.flatMap((s) => s.not))];
  return {
    good: good.length,
    bad: bad.length,
    matters:
      !bad.length || !good.length
        ? []
        : names
            .map((name) => ({ name, failed: part(bad, name), worked: part(good, name) }))
            .filter((x) => x.failed - x.worked >= 0.5)
            .sort((a, b) => b.failed - b.worked - (a.failed - a.worked)),
  };
}
