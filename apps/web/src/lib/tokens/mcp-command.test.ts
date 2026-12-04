import { describe, expect, it } from 'vitest';
import { mcpAddCommand, mcpUrl } from './mcp-command.js';

describe('commande Claude Code', () => {
  it('pointe vers /api/mcp de l’instance, avec le jeton en en-tête', () => {
    expect(mcpUrl('https://plume.example/')).toBe('https://plume.example/api/mcp');
    expect(mcpAddCommand('http://localhost:5173', 'plume_abc')).toBe(
      'claude mcp add --transport http plume http://localhost:5173/api/mcp --header "Authorization: Bearer plume_abc"',
    );
  });
});
