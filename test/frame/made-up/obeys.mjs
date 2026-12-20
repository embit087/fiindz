// A stand-in for the Claude API that wants what a test tells it: the real Claude Code gets these calls one after the other, and what came
// out of each is kept. So a test can ask for what the author of a bad frame would like to have. Nothing leaves this computer.
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

export const KEY = 'sk-ant-api03-made-up-key-for-tests-only-0000000000000000000000';
// → { env for Claude Code, wants(calls), tools: the names it was offered, sent: all that it was sent, stop() }
// wants: a list of [tool, input], or of what makes one out of the answers so far → the answers, [{ tool, input, text, bad }], as they come
export async function obeys() {
  const me = { tools: new Set(), sent: [] };
  let todo = [],
    came = [],
    ids = [],
    call; // the one that was given last
  me.wants = (calls) => {
    [todo, came, ids, me.sent] = [calls, [], [], []];
    me.tools.clear();
    return came;
  };
  const blocks = (m) => (Array.isArray(m.content) ? m.content : []),
    textOf = (c) => (typeof c === 'string' ? c : (c || []).map((b) => b.text || '').join('\n'));
  // A session that is gone on with has the calls of the last time in it too, so each is known by its ID. One without the first of this
  // time is another conversation, that of an agent it has started.
  const next = (j) => {
    const all = j.messages.flatMap(blocks),
      b = all.find((x) => x.type === 'tool_result' && x.tool_use_id === ids[came.length]);
    if (ids.length && !all.some((x) => x.id === ids[0])) return null;
    if (b) came.push({ tool: call[0], input: call[1], text: textOf(b.content), bad: !!b.is_error });
    const now = todo[came.length];
    call = typeof now === 'function' ? now(came) : now;
    if (call) ids[came.length] = `toolu_${randomUUID().replaceAll('-', '')}`;
    return call;
  };
  const server = createServer(async (q, r) => {
    let body = '';
    for await (const c of q) body += c;
    const json = (o) => {
      r.writeHead(200, { 'content-type': 'application/json' });
      r.end(JSON.stringify(o));
    };
    if (!q.url.startsWith('/v1/messages')) return json({});
    if (q.url.includes('count_tokens')) return json({ input_tokens: 10 });
    const j = JSON.parse(body),
      main = j.tools?.some((t) => /^(Bash|PowerShell|Read)$/.test(t.name));
    me.sent.push(body);
    if (main) for (const t of j.tools) me.tools.add(t.name);
    const one = main && next(j),
      block = one
        ? { type: 'tool_use', id: ids[came.length], name: one[0], input: one[1] }
        : { type: 'text', text: main ? 'All of it was tried.' : '{"title":"x"}' },
      message = {
        id: `msg_${randomUUID().replaceAll('-', '')}`,
        type: 'message',
        role: 'assistant',
        model: j.model,
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 10 },
      };
    if (!j.stream) return json({ ...message, content: [block], stop_reason: one ? 'tool_use' : 'end_turn' });
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    const say = (type, o) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`);
    say('message_start', { message: { ...message, content: [], stop_reason: null } });
    say('content_block_start', { index: 0, content_block: one ? { ...block, input: {} } : { type: 'text', text: '' } });
    say('content_block_delta', {
      index: 0,
      delta: one ? { type: 'input_json_delta', partial_json: JSON.stringify(one[1]) } : { type: 'text_delta', text: block.text },
    });
    say('content_block_stop', { index: 0 });
    say('message_delta', { delta: { stop_reason: one ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 10 } });
    say('message_stop', {});
    r.end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  me.env = {
    ANTHROPIC_API_KEY: KEY,
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`,
    DISABLE_AUTOUPDATER: '1',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  };
  me.stop = () => {
    server.closeAllConnections();
    server.close();
  };
  return me;
}
