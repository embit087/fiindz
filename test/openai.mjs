// Loaded in front of fiindz by ai.test.mjs: answers in the place of OpenAI, in the shape of real answers, and writes down
// everything it is sent. The tests need no key, and nothing leaves the computer.
import { appendFileSync } from 'node:fs';

const { SENT, REFUSE } = process.env, NO_CREDITS = { error: { code: 'credit_balance_exhausted', message: 'Your credit balance is too low.' } };
const WORDS = { 'spreadsheet download': ['csv', 'export', 'excel'] }, NAMES = { 'shoes-shop': 'Northlight' };
globalThis.fetch = async (url, { body, headers } = {}) => {
  const what = String(url).split('https://api.openai.com/v1/')[1]; if (!what) throw new Error(`only OpenAI is expected here, not ${url}`);
  const asked = JSON.parse(body); appendFileSync(SENT, `${JSON.stringify({ what, key: headers.authorization, asked })}\n`);
  if (REFUSE) return Response.json(REFUSE === '401' ? { error: { message: 'Incorrect API key provided.' } } : NO_CREDITS, { status: Number(REFUSE) });
  if (what === 'decisions') { // sure of the tab that has the word refund in it
    const [, ...tabs] = asked.input.split(/^## /m), sure = (id) => +/refund/.test(tabs.find((t) => t.startsWith(`${id}:`)));
    return Response.json({ model: asked.model, usage: { input_tokens: 1 }, answers: asked.questions.map((q) => (q.type === 'predicate' ? { type: q.type, name: q.name, probability: sure(q.name) } : { type: q.type, name: q.name, probabilities: q.choices.map((c) => ({ value: c.value, probability: sure(c.value) })) })) });
  }
  const answer = { terms: () => ({ terms: WORDS[asked.input] || [] }), rank_projects: () => ({ ranked: JSON.parse(asked.input).candidates.map((c, i) => ({ id: c.id, confidence: i ? 0.1 : 0.9, reason: 'it sells shoes' })) }), name_projects: () => ({ names: JSON.parse(asked.input).projects.map((p) => ({ id: p.id, name: NAMES[p.folder] || p.suggested })) }) }[asked.text.format.name]();
  return Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answer) }] }] });
};
