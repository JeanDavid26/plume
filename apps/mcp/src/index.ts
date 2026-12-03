#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  HINT_EXPLANATION_MAX,
  HINT_QUESTION_MAX,
  HINT_QUOTE_MAX,
  MistakeCategory,
} from '@plume/shared';
import { z } from 'zod';
import { addHint, getCarnet, getSection, type ReviewScope, type ToolResult } from './tools.js';

/**
 * Serveur MCP lancé par l'API de Plume pour une relecture (`claude -p --mcp-config …`).
 * La section relue est fixée par l'environnement : le modèle ne choisit pas ce qu'il lit.
 */
function scopeFromEnv(env: NodeJS.ProcessEnv): ReviewScope {
  const { PLUME_API_URL, PLUME_ESSAY_ID, PLUME_SECTION_ID, PLUME_API_TOKEN } = env;
  if (!PLUME_API_URL || !PLUME_ESSAY_ID || !PLUME_SECTION_ID || !PLUME_API_TOKEN) {
    throw new Error(
      'PLUME_API_URL, PLUME_ESSAY_ID, PLUME_SECTION_ID et PLUME_API_TOKEN sont requis',
    );
  }
  return {
    apiUrl: PLUME_API_URL,
    essayId: PLUME_ESSAY_ID,
    sectionId: PLUME_SECTION_ID,
    apiToken: PLUME_API_TOKEN,
  };
}

const scope = scopeFromEnv(process.env);
const server = new McpServer({ name: 'plume', version: '0.0.0' });

async function respond(run: () => Promise<ToolResult>) {
  try {
    const result = await run();
    return { content: [{ type: 'text' as const, text: result.text }], isError: result.isError };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: 'text' as const, text: message }], isError: true };
  }
}

server.registerTool(
  'get_section',
  {
    title: 'Lire la section',
    description:
      'La section de l’essai à relire : titre, étape de l’essai, et les phrases de chaque paragraphe avec leur sentenceId et les indices déjà donnés (existingHints : open, fixed ou dismissed), à ne pas reproposer.',
  },
  () => respond(() => getSection(scope)),
);

server.registerTool(
  'get_carnet',
  {
    title: 'Lire le carnet d’erreurs',
    description:
      'Les catégories d’erreurs autorisées et le carnet de l’auteur : ses erreurs fréquentes, à chercher en priorité.',
  },
  () => respond(() => getCarnet(scope)),
);

server.registerTool(
  'add_hint',
  {
    title: 'Ajouter un indice',
    description:
      'Signale une erreur sans la corriger. Plume refuse un indice qui contient la correction ou une réécriture ; le message de refus dit quoi changer.',
    inputSchema: {
      sentenceId: z.string().describe('ID de la phrase (donné par get_section)'),
      category: MistakeCategory.describe('Catégorie d’erreur (liste de get_carnet)'),
      quote: z
        .string()
        .max(HINT_QUOTE_MAX)
        .describe('Passage fautif, recopié exactement depuis la phrase'),
      question: z
        .string()
        .max(HINT_QUESTION_MAX)
        .describe('Question courte qui fait chercher l’erreur, sans donner la réponse'),
      explanation: z
        .string()
        .max(HINT_EXPLANATION_MAX)
        .describe('La règle ou un test pour repérer l’erreur, sans la forme corrigée'),
    },
  },
  (input) => respond(() => addHint(scope, input)),
);

await server.connect(new StdioServerTransport());
