// A stand-in for the Claude API: answers every question with a canned line. In billing it publishes an artifact first (mcp.mjs), and
// for the revenue of the shop it has the program of the shop run. Nothing leaves the machine.
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const port = Number(process.argv[2] || 4599), log = process.argv[3] || null;
const ANSWERS = [[/revenue/i, 'Monthly revenue', 'The revenue comes from report.mjs and the orders.'],
  [/checkout/i, 'Fix checkout bug', 'The cart total was rounded twice. Fixed in cart.js, tests pass.'],
  [/invoice/i, 'Export invoices as PDF', 'Invoices now export as PDF, one file per month.'],
  [/roadmap/i, 'Draft the roadmap', 'A first roadmap with four quarters is in roadmap.md.'],
  [/café|müller|北/i, 'Müller café menu', 'The menu page shows 北 and ü correctly now.']];
const BILLING = path.join(process.platform === 'win32' ? 'C:\\made up' : path.join(os.homedir(), 'made up'), 'billing');
// The revenue of a month (test/frame/made-up/dataset.mjs): Claude Code is told to read the frame it was started in, if there is one, and to
// run the last step of it, else the program with what the person has said about it. The answer is what came out. So the number on the
// screen is the one that this folder, these files and these words give. A letter about the frame is read first, and repeated in the
// answer. → a call of a tool, or the answer
const typed = (m) => (m.role !== 'user' ? [] : typeof m.content === 'string' ? [m.content] : m.content.filter((b) => b.type === 'text').map((b) => b.text)).filter((t) => !/^\s*<system-reminder>/.test(t));
const cameOut = (m) => (Array.isArray(m.content) ? m.content : []).filter((b) => b.type === 'tool_result').map((b) => (typeof b.content === 'string' ? b.content : (b.content || []).map((c) => c.text || '').join('\n')));
function revenue(messages) {
  const said = messages.flatMap(typed).join('\n'), now = messages.slice(messages.findLastIndex((m) => typed(m).length)), results = now.flatMap(cameOut).map((r) => r.replace(/^\s*\d+[→\t]/gm, '')), last = results.at(-1) || '', page = said.match(/^Read (.+?frame\.md) first/m)?.[1];
  const [, letter, who] = typed(now[0] || {}).join('\n').match(/^Read (.+?letter-\w+\.md)\. (\S+) asks/m) || [];
  const run = (command) => ({ name: 'Bash', input: { command, description: 'The revenue of a month' } }), number = last.match(/Revenue (\d{4}-\d\d): ([\d.]+) EUR from (\d+) orders/);
  if ((letter || page) && !results.length) return { name: 'Read', input: { file_path: letter || page } };
  if (!letter && page && results.length === 1) return run(last.split('\n').filter((l) => /report\.mjs .*--month/.test(l)).at(-1) || 'echo no step');
  if (number) return `${letter ? `${who} asks: ${results[0].match(/^(--- \w{10})\n([^]+?)\n\1$/m)?.[2]} ` : ''}The revenue of ${number[1]} is ${number[2]} EUR, from ${number[3]} orders.`;
  if (results.length === (letter ? 1 : 0)) return run(`node report.mjs ~/exports/orders.csv --month 2026-11 --date ${/\bpaid\b/.test(said) ? 'paid --tax without --refunds minus' : 'ordered --tax with --refunds keep'}`);
  return `That did not work: ${last.slice(0, 300)}`;
}
// To give feedback, and to answer it: with the tools of fiindz, which ask the person. → a call of one, what to say at the end, or null when this is about
// something else. Claude Code can ask before it has connected to fiindz: then it is told to wait
function letters(messages, tools = []) {
  const now = messages.slice(messages.findLastIndex((m) => typed(m).length)), words = typed(now[0] || {}).join('\n'), results = now.flatMap(cameOut).filter((r) => r !== 'waited'), has = (name) => tools.some((t) => t.name === `mcp__fiindz__${name}`);
  const [, about] = words.match(/^I want to give feedback on (?:"([^"]+)"|something)/m) || [], [, who, n] = words.match(/^(\S+) has written to me: read letter (\d+) with the tool inbox/m) || [];
  if (!/^I want to give feedback on |has written to me: read letter/m.test(words)) return null;
  if (!has('feedback')) return { name: 'Bash', input: { command: 'sleep 1; echo waited', description: 'Wait a moment' } };
  const call = (name, input) => ({ name: `mcp__fiindz__${name}`, input });
  if (who) return results.length > 1 ? `Done: ${results[1]}` : results.length ? call('send', { to: who, kind: 'answer', answer_to: +n, text: 'The column is filled now. Please read it again.' }) : call('inbox', { number: +n });
  return results.length ? `Done: ${results[0]}` : call('feedback', { about: about || 'ben/monthly-revenue', worked: 'partly', summary: 'The refunds of November are missing.', used_for: ['The revenue of November'], problems: ['The column "refunded" is empty in all 26 rows'], needs: ['Fill that column'] });
}
const pick = (t) => ANSWERS.find(([re]) => re.test(t)) || [null, 'Say hello', 'Hello. Everything here is made up.'];
http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d)).on('end', async () => {
    let j = {}; try { j = JSON.parse(body); } catch {}
    const all = JSON.stringify(j.messages || ''), sys = JSON.stringify(j.system || '');
    const [, title, answer] = pick(all);
    const wantsTitle = /title/i.test(sys) && !j.tools?.length;
    if (log) appendFileSync(log, `${req.method} ${req.url} model=${j.model} stream=${j.stream} tools=${j.tools?.length || 0} title=${wantsTitle} fmt=${JSON.stringify(j.output_config || j.output_format || null)?.slice(0, 200)}\n`);
    if (!req.url.startsWith('/v1/messages')) { res.writeHead(req.url.startsWith('/api/hello') ? 200 : 404, { 'content-type': 'application/json' }); return res.end('{"message":"hello"}'); }
    if (req.url.includes('count_tokens')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"input_tokens":10}'); }
    const sum = (j.tools?.length ? letters(j.messages, j.tools) : null) || (/revenue/i.test(all) && j.tools?.length ? revenue(j.messages) : null), text = wantsTitle ? JSON.stringify({ title }) : typeof sum === 'string' ? sum : answer;
    if (/stay busy/i.test(all) && !wantsTitle) await new Promise((r) => setTimeout(r, 240e3));
    // Claude Code sends the first question before it has connected to mcp.mjs, so until then it is told to read a file
    const todo = j.tools?.length && body.includes(JSON.stringify(BILLING).slice(1, -1)) && /invoice list/.test(all) && !/claude\.ai\/artifact/.test(all), publish = todo && j.tools.find((t) => t.name.endsWith('__publish_version'))?.name;
    const call = sum?.name ? sum : publish ? { name: publish, input: { title: 'Invoice exports', content: '<h1>Invoice exports</h1>' } } : todo && all.split('"tool_result"').length < 8 ? { name: 'Read', input: { file_path: path.join(BILLING, 'package.json') } } : null;
    if (call && call !== sum && !publish) await new Promise((r) => setTimeout(r, 1500));
    const reason = call ? 'tool_use' : 'end_turn', block = call ? { type: 'tool_use', id: `toolu_${randomUUID().replaceAll('-', '')}`, ...call } : { type: 'text', text };
    const msg = { id: `msg_${randomUUID().replaceAll('-', '')}`, type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } };
    if (!j.stream) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ...msg, content: [block], stop_reason: reason })); }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (type, d) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    ev('message_start', { message: msg });
    ev('content_block_start', { index: 0, content_block: call ? { ...block, input: {} } : { type: 'text', text: '' } });
    ev('content_block_delta', { index: 0, delta: call ? { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } : { type: 'text_delta', text } });
    ev('content_block_stop', { index: 0 });
    ev('message_delta', { delta: { stop_reason: reason, stop_sequence: null }, usage: { output_tokens: 10 } });
    ev('message_stop', {});
    res.end();
  });
}).listen(port, '127.0.0.1', () => console.log(`mock api on ${port}`));
