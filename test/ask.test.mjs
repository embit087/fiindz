// npm test: asking OpenAI, Gemini or Jev, with a server on this computer in their place: what is asked again, what is not, and what is said then.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { decide, inParts, parts, sizeOf } from '../lib/ask.mjs';

const JEV = { id: 'jev', key: 'made-up' }, OPENAI = { id: 'openai', key: 'made-up' }, GEMINI = { id: 'gemini', key: 'made-up' }, ASK = [{ name: 'work', ask: 'Is it about work?' }, { name: 'which', ask: 'Which one is it?', of: [['T1', 'one'], ['T2', 'two']] }];
let server, answers = [], asked = [], base;
before(async () => {
  server = createServer(async (q, r) => { let body = ''; for await (const c of q) body += c; asked.push({ at: q.url, key: q.headers.authorization || q.headers['x-goog-api-key'], body: JSON.parse(body), time: performance.now() }); const [status, what, headers] = answers.length > 1 ? answers.shift() : answers[0]; if (status === 'hang') return; r.writeHead(status, headers); r.end(typeof what === 'string' ? what : JSON.stringify(what)); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done)); base = `http://127.0.0.1:${server.address().port}`; process.env.TYPESAFE_BASE_URL = `${base}/`; process.env.GOOGLE_GEMINI_BASE_URL = base;
});
after(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { asked = []; });
const jev = { model: 'jev-1.16.0', usage: { input_tokens: 12 }, answers: { work: { type: 'noul', noul: 0.9 }, which: { type: 'choice', choice: 'T2', confidence: 0.8, probabilities: { T1: 0.1, T2: 0.9 } } } };
const openai = { model: 'gpt-6-luna', usage: { input_tokens: 12 }, answers: [{ name: 'work', type: 'predicate', probability: 0.9 }, { name: 'which', type: 'choice', probabilities: [{ value: 'T1', probability: 0.1 }, { value: 'T2', probability: 0.9 }] }] };
const gemini = { usage: { total_tokens: 12, total_input_tokens: 12, total_output_tokens: 0 }, answers: { which: { type: 'choice', choice: '002 T2', confidence: 0.9, probabilities: { '002 T2': 0.9, '001 T1': 0.1 } }, work: { type: 'noul', noul: 0.9, confidence: 0.9 } } };
const plain = ({ answers: a, ...more }) => ({ ...more, answers: Object.fromEntries([...a].map(([k, v]) => [k, v instanceof Map ? Object.fromEntries(v) : v])) });

test('all three are asked the same in their own words, and the answer is the same', async () => {
  answers = [[200, jev]]; const a = plain(await decide(JEV, 'A text', ASK)); answers = [[200, openai]]; const b = plain(await decide(OPENAI, 'A text', ASK, { base: `${base}/v1` })); answers = [[200, gemini]]; const c = plain(await decide(GEMINI, 'A text', ASK));
  assert.deepEqual(a, { answers: { work: 0.9, which: { T1: 0.1, T2: 0.9 } }, tokens: 12, model: 'jev-1.16.0' }); assert.deepEqual(b, { ...a, model: 'gpt-6-luna' }); assert.deepEqual(c, { ...a, model: 'gemini-decision-2' });
  assert.deepEqual(asked.map(({ time, ...x }) => x), [
    { at: '/v1/systemone', key: 'Bearer made-up', body: { model: 'jev-1.16.0', state: 'A text', questions: { work: { type: 'noul', instructions: 'Is it about work?' }, which: { type: 'choice', instructions: 'Which one is it?', criteria: { T1: 'one', T2: 'two' } } } } },
    { at: '/v1/decisions', key: 'Bearer made-up', body: { model: 'gpt-6-luna', input: 'A text', questions: [{ type: 'predicate', name: 'work', instructions: 'Is it about work?' }, { type: 'choice', name: 'which', instructions: 'Which one is it?', choices: [{ value: 'T1', description: 'one' }, { value: 'T2', description: 'two' }] }] } },
    { at: '/v1beta/decisions', key: 'made-up', body: { model: 'gemini-decision-2', input: 'A text', questions: { work: { type: 'noul', instructions: 'Is it about work?' }, which: { type: 'choice', instructions: 'Which one is it?', criteria: { '001 T1': 'one', '002 T2': 'two' } } } } },
  ]);
  answers = [[200, gemini]]; asked = []; await decide(GEMINI, 'A text', [{ ...ASK[1], of: [...ASK[1].of].reverse() }]); assert.deepEqual(Object.keys(asked[0].body.questions.which.criteria).sort(), ['001 T2', '002 T1'], 'turned around it is another order, also by the letters');
});
test('one that is busy is asked again, and not before the time it says', async () => {
  answers = [[529, {}, { 'retry-after': '1' }], [429, {}], [200, jev]]; assert.equal((await decide(JEV, 'A text', ASK)).tokens, 12);
  assert.equal(asked.length, 3); assert.ok(asked[1].time - asked[0].time > 990, `${asked[1].time - asked[0].time} ms`); assert.ok(asked[2].time - asked[1].time > 2300);
  asked = []; answers = [[429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Please retry in 1.2s.', details: [{ retryDelay: '1.2s' }] } }], [200, gemini]]; assert.equal((await decide(GEMINI, 'A text', ASK)).tokens, 12); assert.ok(asked[1].time - asked[0].time > 1190, 'Gemini says it in the answer');
  asked = []; answers = [[503, '']]; await assert.rejects(decide(JEV, 'A text', ASK, { tries: 2 }), { message: 'Jev answered HTTP 503' }); assert.equal(asked.length, 2);
});
test('one that says no is not asked again, and it is said in words', async () => {
  for (const [who, answer, message, tooLong] of [
    [JEV, [401, { detail: { error_type: 'authentication_error', message: 'Cannot authenticate' } }], 'Jev does not know this key', false], [OPENAI, [401, { error: { message: 'Incorrect API key provided.' } }], 'OpenAI does not know this key', false],
    [OPENAI, [429, { error: { code: 'credit_balance_exhausted', message: 'Your credit balance is too low.' } }], 'the OpenAI key has no credits left', false], [JEV, [422, { detail: { error_type: 'validation_error' } }], 'Jev answered HTTP 422: validation_error', false],
    [JEV, [400, { detail: { error_type: 'max_tokens_exceeded' } }], 'Jev answered HTTP 400: max_tokens_exceeded', true], [JEV, [200, '<html>Sign in to the Wi-Fi</html>'], 'fiindz cannot read what Jev answered', undefined], [JEV, [404, '<html>'], 'Jev answered HTTP 404', false],
    [GEMINI, [400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } }], 'Gemini does not know this key', false], [GEMINI, [402, { error: { message: 'Your prepayment credits are depleted.' } }], 'the Gemini key has no credits left', false],
    [GEMINI, [400, { error: { code: 'invalid_request', message: 'The input token count exceeds the maximum number of tokens allowed (262144).' } }], 'Gemini answered HTTP 400: The input token count exceeds the maximum number of tokens allowed (262144).', true],
  ]) { asked = []; answers = [answer]; await assert.rejects(decide(who, 'A text', ASK, { base }), (e) => { assert.deepEqual([e.message, e.tooLong, !!e.refused], [message, tooLong, false]); return true; }); assert.equal(asked.length, 1, message); }
  answers = [[400, { error: { code: 'safety', message: 'The input was blocked.' } }]]; await assert.rejects(decide(GEMINI, 'A text', ASK), { refused: true, tooLong: false });
});
test('an answer that is missing, or no share of 1, is left out', async () => {
  answers = [[200, { answers: { a: { type: 'noul', noul: 1.2 }, b: { type: 'noul' }, c: { type: 'noul', noul: 0 }, d: { type: 'choice', probabilities: { T1: 'x' } } } }]]; assert.deepEqual(plain(await decide(JEV, 'A text', ASK)).answers, { c: 0 });
});
test('nobody is there, or nobody answers in time', async () => {
  const { port } = await new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const a = s.address(); s.close(() => done(a)); }); });
  await assert.rejects(decide(OPENAI, 'A text', ASK, { base: `http://127.0.0.1:${port}` }), { message: 'OpenAI did not answer (ECONNREFUSED)' });
  for (const answer of [['hang'], [529, {}, { 'retry-after': '20' }]]) { answers = [answer]; const from = performance.now(); await assert.rejects(decide(JEV, 'A text', ASK, { signal: AbortSignal.timeout(300) }), { name: 'TimeoutError' }); assert.ok(performance.now() - from < 2000); }
});
test('what is too much at once is cut into parts, and a part that is still too much into two', async () => {
  const size = (n) => 'x'.repeat(n * 3), cut = (who, list, q = 0, most) => parts(who, list, size, () => size(q), most).map((p) => p.length); assert.equal(sizeOf('abc 北'), 1 + 4 / 3);
  assert.deepEqual(cut(JEV, Array(10).fill(5000)), [4, 4, 2]); assert.deepEqual(cut(JEV, Array(10).fill(1000), 9000), [5, 5]); assert.deepEqual(cut(JEV, [30000, 10, 30000]), [1, 1, 1]); assert.deepEqual(cut(OPENAI, Array(10).fill(5000)), [10]); assert.deepEqual(cut(GEMINI, Array(20).fill(5000)), [16, 4]); for (const who of [OPENAI, GEMINI, JEV]) assert.deepEqual(cut(who, Array(300).fill(1)), [250, 50]); assert.deepEqual(cut(OPENAI, Array(130).fill(1), 0, 60), [60, 60, 10]); assert.deepEqual(cut(JEV, []), []);
  const seen = [], tooLong = Object.assign(new Error('too long'), { tooLong: true }), f = async (part) => { seen.push(part.length); if (part.length > 3) throw tooLong; return part.map((x) => x * 2); };
  assert.deepEqual(await inParts([[1, 2, 3, 4, 5, 6, 7], [8]], f), [2, 4, 6, 8, 10, 12, 14, 16]); assert.deepEqual(seen.sort(), [1, 3, 4, 7, 2, 2].sort());
  const refused = Object.assign(new Error('no'), { refused: true }), picky = async (part) => { if (part.includes(5)) throw refused; return part; };
  assert.deepEqual(await inParts([[1, 2, 3, 4, 5, 6, 7], [8]], picky, ([x], e) => [-x, e === refused]), [1, 2, 3, 4, -5, true, 6, 7, 8], 'one that is refused costs the others nothing'); await assert.rejects(inParts([[4, 5]], picky), refused);
  await assert.rejects(inParts([[1]], async () => { throw tooLong; }), tooLong); await assert.rejects(inParts([[1, 2]], async () => { throw new Error('no'); }), { message: 'no' });
});
