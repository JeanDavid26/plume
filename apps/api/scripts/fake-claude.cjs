#!/usr/bin/env node
// Faux `claude -p` pour les tests : appelle le serveur MCP HTTP décrit par --mcp-config
// (avec son jeton), comme le ferait Claude Code, lit la section et ajoute un indice sur la
// première phrase par l'outil add_hint. Toute la chaîne (API → claude → MCP → API) est
// ainsi testée sans modèle. FAKE_CLAUDE_FAIL=1 simule un échec de Claude Code.

if (process.env.FAKE_CLAUDE_FAIL) {
  console.log(JSON.stringify({ type: 'result', is_error: true, result: 'Quota atteint' }));
  process.exit(1);
}

const args = process.argv.slice(2);
const config = JSON.parse(args[args.indexOf('--mcp-config') + 1]);
const server = config.mcpServers.plume;

let nextId = 1;
async function request(method, params) {
  const res = await fetch(server.url, {
    method: 'POST',
    headers: {
      ...server.headers,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
  });
  if (!res.ok) throw new Error(`MCP : HTTP ${res.status} ${await res.text()}`);
  const message = await res.json();
  if (message.error) throw new Error(message.error.message);
  return message.result;
}

const callTool = (name, args = {}) => request('tools/call', { name, arguments: args });

async function main() {
  await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'fake-claude', version: '0' },
  });

  const section = JSON.parse((await callTool('get_section')).content[0].text);
  const first = section.paragraphs.flat().find((s) => s.text.trim());
  const quote = first.text.trim().split(/\s+/)[0];
  const result = await callTool('add_hint', {
    sentenceId: first.sentenceId,
    category: 'redondance',
    quote,
    question: 'Ce passage apporte-t-il quelque chose au lecteur ?',
    explanation: 'Relis la phrase sans ce passage : si le sens reste entier, il est en trop.',
  });
  const ok = !result.isError;
  console.log(
    JSON.stringify({ type: 'result', is_error: !ok, result: ok ? '1' : result.content[0].text }),
  );
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
