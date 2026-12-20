// Loaded in front of fiindz by ai.test.mjs: answers in the place of OpenAI, of Gemini and of Jev, in the shape of real answers, and
// writes down everything it is sent. The tests need no key, and nothing leaves the computer.
import { appendFileSync } from 'node:fs';

const { SENT, REFUSE } = process.env, NO_CREDITS = { error: { code: 'credit_balance_exhausted', message: 'Your credit balance is too low.' } };
const WORDS = { 'spreadsheet download': ['csv', 'export', 'excel'] }, NAMES = { 'shoes-shop': 'Northlight' };
const most = () => Number(process.env.MOST || 32000), sizeOf = (s) => { const others = (s.match(/[^\x00-\x7f]/g) || []).length; return others + (s.length - others) / 4; }; // as the real Jev counts
// sure of the tab that has the word refund in it, and of the project that is called Northlight
const sure = (text) => { const [, ...all] = text.split(/^## /m); return (id) => +/refund|Northlight/.test(all.find((t) => t.startsWith(`${id}:`))); };
function jev({ model, state, questions, ...more }) {
  if (typeof state !== 'string' || Array.isArray(questions) || !Object.keys(questions).length || Object.keys(more).length) return Response.json({ detail: { error_type: 'validation_error' } }, { status: 422 });
  if (sizeOf(state) + Math.max(...Object.values(questions).map((q) => sizeOf(JSON.stringify(q)))) > most() || sizeOf(state) + sizeOf(JSON.stringify(questions)) > 2 * most()) return Response.json({ detail: { error_type: 'max_tokens_exceeded' } }, { status: 400 });
  const is = sure(state);
  return Response.json({ model, usage: { input_tokens: 1, output_tokens: 1 }, answers: Object.fromEntries(Object.entries(questions).map(([name, { type, criteria }]) => [name, type === 'noul' ? { type, noul: is(name) } : { type, choice: Object.keys(criteria)[0], confidence: 1, probabilities: Object.fromEntries(Object.keys(criteria).map((id) => [id, is(id)])) }])) });
}
// Gemini gives the answers to choose from back by their letters. Text with the word BLOCKED in it, it does not read
function gemini({ model, input, questions, ...more }) {
  const no = (message, code) => Response.json({ error: { message, code } }, { status: 400 });
  if (typeof input !== 'string' || Array.isArray(questions) || !Object.keys(questions).length || !Object.keys(questions).every((q) => /^[\w-]{1,64}$/.test(q)) || Object.keys(more).length) return no("The value is invalid for 'questions'.", 'invalid_request');
  if (/BLOCKED/.test(input)) return no('The input was blocked.', 'safety');
  if (sizeOf(input) + sizeOf(JSON.stringify(questions)) > Number(process.env.MOST || 262144)) return no('The input token count exceeds the maximum number of tokens allowed (262144).', 'invalid_request');
  const is = sure(input);
  return Response.json({ usage: { total_tokens: 1, total_input_tokens: 1, total_output_tokens: 0 }, answers: Object.fromEntries(Object.entries(questions).map(([name, { type, criteria }]) => [name, type === 'noul' ? { type, noul: is(name), confidence: 1 } : { type, choice: Object.keys(criteria).sort()[0], confidence: 1, probabilities: Object.fromEntries(Object.keys(criteria).sort().map((id) => [id, is(id.slice(4))])) }])) });
}
globalThis.fetch = async (url, { body, headers } = {}) => {
  const what = { 'https://api.openai.com/v1/': 'openai', 'https://generativelanguage.googleapis.com/v1beta/': 'gemini', 'https://api.typesafe.ai/v1/': 'jev' }[String(url).replace(/[^/]+$/, '')]; if (!what) throw new Error(`only OpenAI, Gemini and Jev are expected here, not ${url}`);
  const asked = JSON.parse(body), path = String(url).split('/').pop(); appendFileSync(SENT, `${JSON.stringify({ to: what, what: path, key: headers.authorization || headers['x-goog-api-key'], asked })}\n`);
  if (REFUSE === '401' && what === 'gemini') return Response.json({ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }, { status: 400 });
  if (REFUSE) return Response.json(REFUSE === '401' ? { error: { message: 'Incorrect API key provided.' } } : NO_CREDITS, { status: Number(REFUSE) });
  if (what !== 'openai') return path === { jev: 'systemone', gemini: 'decisions' }[what] ? { jev, gemini }[what](asked) : new Response('', { status: 404 });
  if (path === 'decisions') {
    const is = sure(asked.input);
    return Response.json({ model: asked.model, usage: { input_tokens: 1 }, answers: asked.questions.map((q) => (q.type === 'predicate' ? { type: q.type, name: q.name, probability: is(q.name) } : { type: q.type, name: q.name, probabilities: q.choices.map((c) => ({ value: c.value, probability: is(c.value) })) })) });
  }
  const answer = { terms: () => ({ terms: WORDS[asked.input] || [] }), rank_projects: () => ({ ranked: JSON.parse(asked.input).candidates.map((c, i) => ({ id: c.id, confidence: i ? 0.1 : 0.9, reason: 'it sells shoes' })) }), name_projects: () => ({ names: JSON.parse(asked.input).projects.map((p) => ({ id: p.id, name: NAMES[p.folder] || p.suggested })) }) }[asked.text.format.name]();
  return Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answer) }] }] });
};
