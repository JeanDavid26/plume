/** Adresse du serveur MCP de Plume, vue depuis le navigateur (même origine que l'app). */
export function mcpUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/api/mcp`;
}

/** Commande Claude Code qui branche le serveur MCP de Plume avec ce jeton. */
export function mcpAddCommand(origin: string, token: string): string {
  return `claude mcp add --transport http plume ${mcpUrl(origin)} --header "Authorization: Bearer ${token}"`;
}
