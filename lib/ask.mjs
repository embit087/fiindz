// Who decides when AI is on: OpenAI, Gemini of Google (fiindz --ai gemini) or Jev of TypeSafe (fiindz --ai jev). All get the same text
// and the same questions, with yes or no or with one answer of several, and all say how sure they are. How each of them wants that
// written is in here and nowhere else.
// Only OpenAI is also asked to write: names for projects and other words for a search. The other two decide and write nothing.

const clean = (base) => base.replace(/\/$/, ''), bearer = (key) => ({ authorization: `Bearer ${key}` });
export const SERVICES = {
  openai: {
    name: 'OpenAI', whose: 'OpenAI', model: 'gpt-6-luna', writes: true,
    at: (base = 'https://api.openai.com/v1') => `${clean(base)}/decisions`, heads: bearer,
    asks: (text, questions) => ({ input: text, questions: questions.map(({ name, ask, of }) => (of ? { type: 'choice', name, instructions: ask, choices: of.map(([value, description]) => ({ value, description })) } : { type: 'predicate', name, instructions: ask })) }),
    reads: (answers) => answers.map((a) => [a.name, a.probabilities ? new Map(a.probabilities.map((p) => [p.value, p.probability])) : a.probability]),
    most: { count: 250 }, // 255 answers to choose from
  },
  gemini: {
    name: 'Gemini', whose: 'Google', model: 'gemini-decision-2',
    at: () => `${clean(process.env.GOOGLE_GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com')}/v1beta/decisions`, heads: (key) => ({ 'x-goog-api-key': key }),
    // it sorts the answers to choose from by their letters. The number in front keeps our order, and turned around is another one
    asks: (text, questions) => ({ input: text, questions: Object.fromEntries(questions.map(({ name, ask, of }) => [name, of ? { type: 'choice', instructions: ask, criteria: Object.fromEntries(of.map(([value, what], i) => [`${String(i + 1).padStart(3, '0')} ${value}`, what])) } : { type: 'noul', instructions: ask }])) }),
    reads: (answers) => Object.entries(answers).map(([name, a]) => [name, a.probabilities ? new Map(Object.entries(a.probabilities).map(([value, p]) => [value.slice(4), p])) : a.noul]),
    most: { text: 80000, all: 80000, count: 250 }, // it takes 262,144 tokens, and a digit is one of them
    limits: { in: 0.5, both: 0.7, out: 0.1, line: 0.15 }, // for frame/sort.mjs: it says 0.6 where the others say 0.9, and 0.02 where it is out
    note: 'With a key of the free tier Google uses what is sent to improve its products, and people may read it. With a paid key it does not.',
  },
  jev: {
    name: 'Jev', whose: 'TypeSafe, the company behind Jev', model: 'jev-1.16.0',
    at: () => `${clean(process.env.TYPESAFE_BASE_URL || 'https://api.typesafe.ai')}/v1/systemone`, heads: bearer,
    asks: (text, questions) => ({ state: text, questions: Object.fromEntries(questions.map(({ name, ask, of }) => [name, of ? { type: 'choice', instructions: ask, criteria: Object.fromEntries(of) } : { type: 'noul', instructions: ask }])) }),
    reads: (answers) => Object.entries(answers).map(([name, a]) => [name, a.probabilities ? new Map(Object.entries(a.probabilities)) : a.noul]),
    most: { text: 24000, all: 52000, count: 250 }, // it takes 32,000 tokens of text with one question and 64,000 with all of them, and sizeOf only guesses
  },
};

const wait = (ms, signal) => new Promise((done) => { const t = setTimeout(done, ms); signal?.addEventListener('abort', () => { clearTimeout(t); done(); }, { once: true }); });
const sure = (p) => (p instanceof Map ? [...p.values()].every(sure) : typeof p === 'number' && p >= 0 && p <= 1);

// who: { id, key }. questions: [{ name, ask: 'a question with yes or no' }], or with of: [[value, what it is], …] one to choose
// → { answers: Map(name → how sure it is of yes, 0 to 1, or Map(value → how sure)), tokens, model }. What it did not answer is not in there.
// tries: how often one that is busy is asked. One that fails, or is not there, is asked 3 times at most.
export async function decide({ id, key }, text, questions, { signal, tries = 3, base } = {}) {
  const { name, model, at, heads, asks, reads } = SERVICES[id];
  for (let n = 1; ; n++) {
    let res, said = '', out = {};
    try {
      res = await fetch(at(base), { method: 'POST', headers: { 'content-type': 'application/json', ...heads(key) }, body: JSON.stringify({ model, ...asks(text, questions) }), signal: signal || AbortSignal.timeout(25000) });
      said = await res.text();
    } catch (e) {
      if (signal?.aborted) throw e;
      if (n < Math.min(tries, 3)) { await wait(400 * n, signal); continue; }
      throw new Error(`${name} did not answer (${e.cause?.code || e.name})`);
    }
    const empty = res.status === 402 || /insufficient_quota|credit_balance/.test(said), busy = res.status === 429 || res.status === 529;
    const later = Number(res.headers.get('retry-after') || said.match(/retry(?:Delay"?:\s*"|\s+in\s+)([\d.]+)s/i)?.[1]);
    if ((busy || res.status >= 500) && n < (busy ? tries : Math.min(tries, 3)) && !empty) { await wait(Math.min(20, later || 0.6 * n * n) * 1000, signal); continue; }
    try { out = JSON.parse(said) || {}; } catch {}
    if (!res.ok) {
      const why = out.error?.message || out.detail?.message || out.detail?.error_type || '';
      throw Object.assign(new Error(empty ? `the ${name} key has no credits left` : res.status === 401 || /API_KEY_INVALID/.test(said) ? `${name} does not know this key` : `${name} answered HTTP ${res.status}${why && `: ${String(why).replace(/\s+/g, ' ').slice(0, 140)}`}`),
        { tooLong: /max_tokens_exceeded|context_length_exceeded|exceeds the maximum number of tokens/.test(said), refused: /"code":\s*"(safety|prohibited_content|blocklist|content_blocked)"/.test(said) });
    }
    if (!out.answers) throw new Error(`fiindz cannot read what ${name} answered`);
    return { answers: new Map(reads(out.answers).filter(([, p]) => sure(p))), tokens: out.usage?.input_tokens || out.usage?.total_input_tokens || 0, model: out.model || model };
  }
}

// About how many tokens a text has. Jev counted one for 4 letters, one for 2.4 characters of a path, and one for each Chinese character.
export const sizeOf = (s) => { const others = (s.match(/[^\x00-\x7f]/g) || []).length; return others + (s.length - others) / 3; };
// Cuts a list into parts that can be read at once. inText, inQuestions: what of an item is in the text, and in the questions about it
export function parts({ id }, list, inText, inQuestions, most = Infinity) {
  const { text: ofText = Infinity, all: ofAll = Infinity, count } = SERVICES[id].most, out = [];
  let text = 0, all = 0;
  for (const x of list) {
    const t = sizeOf(inText(x)), q = sizeOf(inQuestions(x)), part = out.at(-1);
    if (!part || part.length >= Math.min(most, count) || text + t > ofText || all + t + q > ofAll) { out.push([x]); text = t; all = t + q; } else { part.push(x); text += t; all += t + q; }
  }
  return out;
}
// f(part) for all of them at once → what they gave, in order. A part that is too long after all is cut in two, and so is one that the
// service refuses to read, until the one thing it refuses is alone. without(part, e): what is said of that.
export async function inParts(list, f, without) {
  const one = async (part) => {
    try { return await f(part); } catch (e) {
      if (e.refused && part.length === 1 && without) return without(part, e);
      if (!(e.tooLong || e.refused) || part.length < 2) throw e;
      const half = part.length >> 1; return (await Promise.all([one(part.slice(0, half)), one(part.slice(half))])).flat();
    }
  };
  return (await Promise.all(list.map(one))).flat();
}
