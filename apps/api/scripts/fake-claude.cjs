#!/usr/bin/env node
// Faux `claude -p` pour les tests : lance le serveur MCP décrit par --mcp-config, comme le
// ferait Claude Code, lit la section et ajoute un indice sur la première phrase par l'outil
// add_hint. Toute la chaîne (API → claude → MCP → API) est ainsi testée sans modèle.
// FAKE_CLAUDE_FAIL=1 simule un échec de Claude Code.
const { spawn } = require('node:child_process');
const readline = require('node:readline');

if (process.env.FAKE_CLAUDE_FAIL) {
  console.log(JSON.stringify({ type: 'result', is_error: true, result: 'Quota atteint' }));
  process.exit(1);
}

const args = process.argv.slice(2);
const config = JSON.parse(args[args.indexOf('--mcp-config') + 1]);
const server = config.mcpServers.plume;
const child = spawn(server.command, server.args, {
  env: { ...process.env, ...server.env },
  stdio: ['pipe', 'pipe', 'inherit'],
});

let nextId = 1;
const pending = new Map();
readline.createInterface({ input: child.stdout }).on('line', (line) => {
  const message = JSON.parse(line);
  if (message.id !== undefined && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
});

function request(method, params) {
  const id = nextId++;
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  return new Promise((resolve) => pending.set(id, resolve));
}

const callTool = async (name, args = {}) => {
  const res = await request('tools/call', { name, arguments: args });
  if (res.error) throw new Error(res.error.message);
  return res.result;
};

async function main() {
  await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'fake-claude', version: '0' },
  });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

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
  child.kill();
  const ok = !result.isError;
  console.log(
    JSON.stringify({ type: 'result', is_error: !ok, result: ok ? '1' : result.content[0].text }),
  );
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  child.kill();
  console.error(error);
  process.exit(1);
});
