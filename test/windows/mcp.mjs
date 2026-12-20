// A stand-in for the connector with which a session of Claude Code publishes an artifact (MCP over stdio). Its answer has the
// link of the artifact, as that of the real one has, and Claude Code itself writes both down.
import readline from 'node:readline';

for await (const line of readline.createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) continue;
  const result = { initialize: { protocolVersion: params?.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'made-up', version: '1.0.0' } },
    'tools/list': { tools: [{ name: 'publish_version', description: 'Publishes a page as an artifact.', inputSchema: { type: 'object', properties: { title: { type: 'string' }, content: { type: 'string' } } } }] },
    'tools/call': { content: [{ type: 'text', text: '{"url":"https://claude.ai/artifact/11111111-0000-4000-8000-000000000001","version":"1"}' }] } }[method] || {};
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
}
