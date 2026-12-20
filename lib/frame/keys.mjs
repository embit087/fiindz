// The keys of a person, and what is locked with them. Everything is node:crypto: X25519 to send something to one person, Ed25519
// to sign, AES-256-GCM to lock, scrypt to make a key of a passphrase. The server gets none of the keys that open anything.
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  randomInt,
  scrypt,
  sign,
  verify,
} from 'node:crypto';

export const b64 = (b) => Buffer.from(b).toString('base64url'),
  un64 = (s) => Buffer.from(String(s || ''), 'base64url'),
  sha = (b) => createHash('sha256').update(b).digest();
// What something is about, so that nothing can be moved to another place: a list, because in a joined text ["a", "bc"] and ["ab", "c"] are the same.
const told = (about) => Buffer.from(JSON.stringify(about));

// ───────────────────────── locks ─────────────────────────

export function lock(bytes, key, about) {
  const iv = randomBytes(12),
    c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(told(about));
  return Buffer.concat([iv, c.update(bytes), c.final(), c.getAuthTag()]);
}
export function unlock(b, key, about) {
  if (b.length < 28) throw new Error('too short');
  const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(told(about));
  d.setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]);
}

// ───────────────────────── a person ─────────────────────────

const pair = (type) => {
    const { x, d } = generateKeyPairSync(type).privateKey.export({ format: 'jwk' });
    return { x, d };
  },
  CURVE = { x25519: 'X25519', ed25519: 'Ed25519' };
const open_ = (type, { x }) => createPublicKey({ key: { kty: 'OKP', crv: CURVE[type], x }, format: 'jwk' }),
  own = (type, { x, d }) => createPrivateKey({ key: { kty: 'OKP', crv: CURVE[type], x, d }, format: 'jwk' });
export const newKeys = () => ({ sign: pair('ed25519'), box: pair('x25519') });
export const publicOf = (k) => ({ sign: k.sign.x, box: k.box.x });
export const isPublic = (p) => !!p && ['sign', 'box'].every((k) => typeof p[k] === 'string' && /^[\w-]{43}$/.test(p[k]));

export const signed = (k, about) => b64(sign(null, told(about), own('ed25519', k.sign)));
export const isSigned = (p, about, s) => {
  try {
    return verify(null, told(about), open_('ed25519', { x: p.sign }), un64(s));
  } catch {
    return false;
  }
};

// For one person: a new key each time, of which only the two of them can make the same secret.
const secret = (mine, theirs, about) =>
  Buffer.from(
    hkdfSync(
      'sha256',
      diffieHellman({ privateKey: own('x25519', mine), publicKey: open_('x25519', theirs) }),
      Buffer.concat([un64(about.from), un64(about.to)]),
      told(about.what),
      32,
    ),
  );
export function lockFor(bytes, box, what) {
  const once = pair('x25519');
  return Buffer.concat([un64(once.x), lock(bytes, secret(once, { x: box }, { from: once.x, to: box, what }), what)]);
}
export function unlockMine(b, k, what) {
  const from = b64(b.subarray(0, 32));
  return unlock(b.subarray(32), secret(k.box, { x: from }, { from, to: k.box.x, what }), what);
}

// ───────────────────────── the passphrase ─────────────────────────

// Two keys out of it: one signs in, and one locks the private keys for a second computer. Nobody gets the second one out of the first.
// They are made for one address, the one that was typed: a server that only says it is another one gets nothing that opens anything there.
// Trying one passphrase takes 128 MB and a third of a second, whoever does it.
const COST = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 << 20 };
export const plain = (s) => String(s).normalize('NFKC').trim().replace(/\s+/g, ' ');
export const doorOf = (address) => {
  const u = new URL(address);
  return `${u.hostname.replace(/\.$/, '')}:${u.port || (u.protocol === 'https:' ? 443 : 80)}${u.pathname.replace(/\/+$/, '')}`;
};
export const fromPassphrase = (passphrase, name, address, server) =>
  new Promise((done, no) =>
    scrypt(plain(passphrase), `fiindz ${doorOf(address)} ${server} ${name}`, 64, COST, (e, b) =>
      e ? no(e) : done({ auth: b64(hkdfSync('sha256', b, '', 'sign in', 32)), keep: Buffer.from(hkdfSync('sha256', b, '', 'keys', 32)) }),
    ),
  );
export const keepKeys = (keys, keep, name, server) => b64(lock(Buffer.from(JSON.stringify(keys)), keep, ['keys', server, name]));
export function openKeys(s, keep, name, server) {
  const k = JSON.parse(unlock(un64(s), keep, ['keys', server, name]));
  if (!isPublic(publicOf(k))) throw new Error('these are no keys');
  return k;
}

// ───────────────────────── words ─────────────────────────

// 256 words that sound unlike each other, so that two people can compare a key on the phone. Each is one byte of it.
export const WORDS =
  `acid actor agent album amber anchor angel apple april arch army arrow atlas attic aunt autumn bacon badge baker bamboo banjo barn basil beach bell bench bird biscuit blanket boat bonus border bottle branch bread brick bridge broom bucket butter cabin cactus camel candle canyon carpet castle cedar chalk cherry chess circus clay clock cloud coach cobra coffee copper coral cotton cousin crane cricket crown daisy dance desert diary dinner doctor dolphin donkey dragon dream drum eagle earth easel echo elbow elephant ember engine evening fabric falcon farmer feather fence ferry fiddle finger flame flute forest fossil fountain fox galaxy garage garden garlic ghost ginger giraffe glove goblet granite grape guitar hammer harbor harvest hazel helmet hero honey horse hotel husky iceberg igloo indigo insect island ivory jacket jaguar jelly jewel jungle kayak kettle kitchen kite koala ladder lagoon lantern lemon library lily lion lizard lobster lotus magnet mango maple marble meadow melon mirror monkey moon mosaic mountain museum napkin nectar needle nephew nickel noodle north nutmeg oasis ocean office olive onion opera orchid otter owl oxygen paddle palace panda paper parrot pearl pebble pepper piano pigeon pilot planet pocket poem potato pumpkin puzzle quartz queen quilt rabbit radio raven ribbon river robot rocket saddle salmon sandal saturn scarf school shadow silver sister spider spoon squid stadium storm sugar summit sunday swan tailor teapot temple thunder ticket tiger timber tomato tower tractor trumpet tulip tunnel turtle umbrella uncle unicorn valley vanilla velvet village violin volcano waffle walnut whale whistle window winter wizard wolf yogurt zebra zipper`.split(
    ' ',
  );
export const fingerprint = (name, p) => sha(told(['person', name, p.sign, p.box])).subarray(0, 8);
export const wordsOf = (name, p) => [...fingerprint(name, p)].map((b) => WORDS[b]).join(' ');
export const somePassphrase = () => Array.from({ length: 6 }, () => WORDS[randomInt(256)]).join(' ');
