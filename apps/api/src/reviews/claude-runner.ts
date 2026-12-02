import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';

export interface ClaudeRunOptions {
  claudeBin: string;
  model: string;
  timeoutMs: number;
  prompt: string;
  /** Environnement du serveur MCP : API, essai et section relus. */
  mcpEnv: Record<string, string>;
}

/** Point d'entrée du serveur MCP de Plume (paquet @plume/mcp, compilé). */
export function mcpEntry(): string {
  return createRequire(__filename).resolve('@plume/mcp');
}

/**
 * Lance `claude -p` avec le seul serveur MCP de Plume et aucun outil intégré. Claude Code
 * utilise le compte connecté sur la machine (le quota de l'abonnement) : `ANTHROPIC_API_KEY`
 * est retirée de l'environnement, sinon il passerait par l'API, facturée au token. Pour la
 * même raison, pas de `--bare` (qui n'accepte qu'une clé d'API).
 */
export function runClaude(options: ClaudeRunOptions): Promise<void> {
  const mcpConfig = {
    mcpServers: {
      plume: { command: process.execPath, args: [mcpEntry()], env: options.mcpEnv },
    },
  };
  const args = [
    '-p',
    options.prompt,
    '--model',
    options.model,
    '--mcp-config',
    JSON.stringify(mcpConfig),
    '--strict-mcp-config',
    '--tools',
    '',
    '--allowedTools',
    'mcp__plume',
    '--output-format',
    'json',
    '--no-session-persistence',
  ];
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;

  return new Promise((resolve, reject) => {
    // Dossier neutre : pas de contexte de projet chargé pour une relecture
    const child = spawn(options.claudeBin, args, {
      cwd: tmpdir(),
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('Relecture trop longue : arrêtée.'));
    }, options.timeoutMs);
    child.on('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(
        new Error(
          error.code === 'ENOENT'
            ? `Claude Code introuvable (${options.claudeBin}) : installe-le et connecte-toi (claude /login).`
            : error.message,
        ),
      );
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && !isErrorResult(stdout)) resolve();
      else reject(new Error(failureMessage(stdout, stderr, code)));
    });
  });
}

function parseResult(stdout: string): { is_error?: boolean; result?: string } | null {
  try {
    return JSON.parse(stdout) as { is_error?: boolean; result?: string };
  } catch {
    return null;
  }
}

function isErrorResult(stdout: string): boolean {
  return parseResult(stdout)?.is_error === true;
}

function failureMessage(stdout: string, stderr: string, code: number | null): string {
  const result = parseResult(stdout)?.result;
  const detail = (result || stderr || stdout).trim().split('\n').slice(-3).join(' ');
  return `Relecture impossible (code ${code ?? '?'}) : ${detail.slice(0, 300) || 'aucun détail'}`;
}
