// A stand-in for the Claude API: answers every question with a canned line. In billing it publishes an artifact first (mcp.mjs).
// Nothing leaves the machine.
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const port = Number(process.argv[2] || 4599), log = process.argv[3] || null;
const ANSWERS = [[/checkout/i, 'Fix checkout bug', 'The cart total was rounded twice. Fixed in cart.js, tests pass.'],
  [/invoice/i, 'Export invoices as PDF', 'Invoices now export as PDF, one file per month.'],
  [/roadmap/i, 'Draft the roadmap', 'A first roadmap with four quarters is in roadmap.md.'],
  [/café|müller|北/i, 'Müller café menu', 'The menu page shows 北 and ü correctly now.']];
const BILLING = path.join(process.platform === 'win32' ? 'C:\\made up' : path.join(os.homedir(), 'made up'), 'billing');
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
    const text = wantsTitle ? JSON.stringify({ title }) : answer;
    if (/stay busy/i.test(all) && !wantsTitle) await new Promise((r) => setTimeout(r, 240e3));
    // Claude Code sends the first question before it has connected to mcp.mjs, so until then it is told to read a file
    const todo = j.tools?.length && body.includes(JSON.stringify(BILLING).slice(1, -1)) && /invoice list/.test(all) && !/claude\.ai\/artifact/.test(all), publish = todo && j.tools.find((t) => t.name.endsWith('__publish_version'))?.name;
    const call = publish ? { name: publish, input: { title: 'Invoice exports', content: '<h1>Invoice exports</h1>' } } : todo && all.split('"tool_result"').length < 8 ? { name: 'Read', input: { file_path: path.join(BILLING, 'package.json') } } : null;
    if (call && !publish) await new Promise((r) => setTimeout(r, 1500));
    const reason = call ? 'tool_use' : 'end_turn', block = call ? { type: 'tool_use', id: `toolu_${randomUUID().replaceAll('-', '')}`, ...call } : { type: 'text', text };
    const msg = { id: 'msg_made_up', type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } };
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
