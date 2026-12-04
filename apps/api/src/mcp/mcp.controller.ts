import { Controller, Delete, Get, HttpCode, Logger, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import {
  HINT_EXPLANATION_MAX,
  HINT_QUESTION_MAX,
  HINT_QUOTE_MAX,
  MistakeCategory,
} from '@plume/shared';
import { ReviewAccess, type AuthedRequest } from '../auth/session.guard';
import { McpTools, ToolError, type McpScope, type ToolResult } from './mcp-tools';

/** Consignes données au client MCP (Claude Code de l'auteur) à la connexion. */
export const MCP_INSTRUCTIONS = [
  'Plume est l’outil d’écriture de l’auteur, qui apprend à mieux écrire en français.',
  'Règle absolue : ne réécris jamais son texte et ne donne jamais la correction, ni dans add_hint ni dans tes réponses. Tu pointes l’erreur ; c’est lui qui corrige.',
  'Pour relire : list_essays, puis get_outline pour choisir la section, get_section pour la lire, get_carnet pour les catégories et ses erreurs fréquentes, puis add_hint pour chaque vraie erreur (8 au plus).',
  'Ne repropose pas une erreur déjà dans existingHints. Si add_hint refuse un indice, corrige-le selon le message ou abandonne-le.',
].join('\n');

const essayIdArg = z.string().optional().describe('ID de l’essai (donné par list_essays)');
const sectionIdArg = z.string().optional().describe('ID de la section (donné par get_outline)');

/**
 * Serveur MCP de Plume en HTTP (transport « streamable HTTP » sans état) : un serveur par
 * requête, pour l'utilisateur du jeton. Jeton personnel (`plume_…`) : tous ses essais.
 * Jeton de relecture (bouton « Relire ») : l'essai et la section relus seulement.
 */
@Controller('mcp')
export class McpController {
  private readonly logger = new Logger(McpController.name);

  constructor(private readonly tools: McpTools) {}

  private server(scope: McpScope): McpServer {
    const server = new McpServer(
      { name: 'plume', version: '1.0.0' },
      { instructions: MCP_INSTRUCTIONS },
    );
    const run = async (fn: () => Promise<ToolResult>) => {
      try {
        const result = await fn();
        return { content: [{ type: 'text' as const, text: result.text }], isError: result.isError };
      } catch (error) {
        if (!(error instanceof ToolError)) this.logger.warn((error as Error).message);
        const message = error instanceof Error ? error.message : String(error);
        return { content: [{ type: 'text' as const, text: message }], isError: true };
      }
    };

    server.registerTool(
      'list_essays',
      {
        title: 'Lister les essais',
        description: 'Les essais de l’auteur : essayId, titre, étape, nombre de mots.',
      },
      () => run(() => this.tools.listEssays(scope)),
    );
    server.registerTool(
      'get_outline',
      {
        title: 'Plan d’un essai',
        description:
          'Les sections d’un essai : sectionId, titre, nombre de paragraphes et de mots, début du texte.',
        inputSchema: { essayId: essayIdArg },
      },
      ({ essayId }) => run(() => this.tools.getOutline(scope, essayId)),
    );
    server.registerTool(
      'get_section',
      {
        title: 'Lire une section',
        description:
          'Une section, phrase par phrase : sentenceId, texte, et les indices déjà donnés (existingHints : open, fixed ou dismissed), à ne pas reproposer.',
        inputSchema: { essayId: essayIdArg, sectionId: sectionIdArg },
      },
      ({ essayId, sectionId }) => run(() => this.tools.getSection(scope, essayId, sectionId)),
    );
    server.registerTool(
      'get_carnet',
      {
        title: 'Lire le carnet d’erreurs',
        description:
          'Les catégories d’erreurs autorisées et le carnet de l’auteur : ses erreurs fréquentes, à chercher en priorité.',
      },
      () => run(() => this.tools.getCarnet(scope)),
    );
    server.registerTool(
      'add_hint',
      {
        title: 'Ajouter un indice',
        description:
          'Signale une erreur sans la corriger. Plume refuse un indice qui contient la correction ou une réécriture ; le message de refus dit quoi changer.',
        inputSchema: {
          essayId: essayIdArg,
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
      (input) => run(() => this.tools.addHint(scope, input)),
    );
    return server;
  }

  @ReviewAccess()
  @Post()
  async handle(@Req() req: AuthedRequest, @Res() res: Response): Promise<void> {
    const scope: McpScope = { ownerId: req.user!.id, review: req.reviewScope };
    const server = this.server(scope);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  /** Sans état : pas de flux serveur → client ni de session à fermer. */
  @ReviewAccess()
  @Get()
  @HttpCode(405)
  noStream(): { message: string } {
    return { message: 'Méthode non prise en charge : utilise POST.' };
  }

  @ReviewAccess()
  @Delete()
  @HttpCode(405)
  noSession(): { message: string } {
    return { message: 'Méthode non prise en charge : utilise POST.' };
  }
}
