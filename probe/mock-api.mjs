// A stand-in for the Claude API: answers every question with a canned line. Nothing leaves the machine.
import http from 'node:http';
import { appendFileSync } from 'node:fs';
const port = Number(process.argv[2] || 4599), log = process.argv[3] || null;
const ANSWERS = [[/checkout/i, 'Fix checkout bug', 'The cart total was rounded twice. Fixed in cart.js, tests pass.'],
  [/invoice/i, 'Export invoices as PDF', 'Invoices now export as PDF, one file per month.'],
  [/roadmap/i, 'Draft the roadmap', 'A first roadmap with four quarters is in roadmap.md.'],
  [/café|müller|北/i, 'Müller café menu', 'The menu page shows 北 and ü correctly now.']];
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
    const msg = { id: 'msg_made_up', type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } };
    if (!j.stream) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ...msg, content: [{ type: 'text', text }], stop_reason: 'end_turn' })); }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (type, d) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    ev('message_start', { message: msg });
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
    ev('content_block_stop', { index: 0 });
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 10 } });
    ev('message_stop', {});
    res.end();
  });
}).listen(port, '127.0.0.1', () => console.log(`mock api on ${port}`));
