import { HttpException, Injectable } from '@nestjs/common';
import {
  ESSAY_STAGE_LABELS,
  MISTAKE_CATEGORIES,
  MISTAKE_FAMILIES,
  sentenceText,
  type CreateHintRequest,
  type Section,
} from '@plume/shared';
import { EssaysService } from '../essays/essays.service';
import { HintsService } from '../hints/hints.service';
import { MistakesService } from '../mistakes/mistakes.service';

/**
 * Pour qui travaille le serveur MCP : l'auteur, et, pour une relecture lancée par le bouton
 * « Relire », l'essai et la section relus (rien d'autre n'est accessible).
 */
export interface McpScope {
  ownerId: string;
  review?: { essayId: string; sectionId: string };
}

export interface ToolResult {
  text: string;
  isError?: boolean;
}

export class ToolError extends Error {}

export type AddHintInput = Omit<CreateHintRequest, 'essayId'> & { essayId?: string };

const json = (value: unknown): ToolResult => ({ text: JSON.stringify(value, null, 2) });
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * Outils du serveur MCP de Plume, branchés directement sur les services : lire ses essais,
 * une section et son carnet, proposer des indices (validés par `checkHint` : jamais de
 * correction ni de réécriture). Aucun outil ne modifie le texte.
 */
@Injectable()
export class McpTools {
  constructor(
    private readonly essays: EssaysService,
    private readonly hints: HintsService,
    private readonly mistakes: MistakesService,
  ) {}

  /** Essai visé : celui de la relecture s'il y en a une, sinon celui demandé. */
  private essayIdFor(scope: McpScope, essayId?: string): string {
    if (scope.review) {
      if (essayId && essayId !== scope.review.essayId) {
        throw new ToolError('Cette relecture ne porte que sur un essai : celui de get_section.');
      }
      return scope.review.essayId;
    }
    if (!essayId) throw new ToolError('essayId est requis (voir list_essays).');
    return essayId;
  }

  private sectionIdFor(scope: McpScope, sectionId?: string): string {
    if (scope.review) {
      if (sectionId && sectionId !== scope.review.sectionId) {
        throw new ToolError('Cette relecture ne porte que sur une section : celle de get_section.');
      }
      return scope.review.sectionId;
    }
    if (!sectionId) throw new ToolError('sectionId est requis (voir get_outline).');
    return sectionId;
  }

  private async load(scope: McpScope, essayId?: string, sectionId?: string) {
    const essay = await this.essays.get(scope.ownerId, this.essayIdFor(scope, essayId));
    const id = this.sectionIdFor(scope, sectionId);
    const section = essay.sections.find((s) => s.id === id);
    if (!section) throw new ToolError(`Section ${id} introuvable dans cet essai.`);
    return { essay, section };
  }

  async listEssays(scope: McpScope): Promise<ToolResult> {
    const all = await this.essays.list(scope.ownerId);
    const visible = scope.review ? all.filter((e) => e.id === scope.review!.essayId) : all;
    return json(
      visible.map((e) => ({
        essayId: e.id,
        title: e.title || 'Sans titre',
        stage: ESSAY_STAGE_LABELS[e.stage],
        wordCount: e.wordCount,
        updatedAt: e.updatedAt,
      })),
    );
  }

  async getOutline(scope: McpScope, essayId?: string): Promise<ToolResult> {
    const essay = await this.essays.get(scope.ownerId, this.essayIdFor(scope, essayId));
    const sections = scope.review
      ? essay.sections.filter((s) => s.id === scope.review!.sectionId)
      : essay.sections;
    return json({
      essayId: essay.id,
      essayTitle: essay.title || 'Sans titre',
      stage: ESSAY_STAGE_LABELS[essay.stage],
      sections: sections.map((s, index) => outlineEntry(s, index)),
    });
  }

  async getSection(scope: McpScope, essayId?: string, sectionId?: string): Promise<ToolResult> {
    const { essay, section } = await this.load(scope, essayId, sectionId);
    const hints = await this.hints.list(scope.ownerId, essay.id);
    const existing = (sentenceId: string) =>
      hints
        .filter((h) => h.sentenceId === sentenceId && !h.orphan)
        .map(({ category, quote, status }) => ({ category, quote, status }));
    return json({
      essayId: essay.id,
      essayTitle: essay.title,
      stage: ESSAY_STAGE_LABELS[essay.stage],
      sectionId: section.id,
      sectionTitle: section.title,
      paragraphs: section.paragraphs.map((p) =>
        p.sentences.map((s) => {
          const previous = existing(s.id);
          return {
            sentenceId: s.id,
            text: sentenceText(s),
            ...(previous.length ? { existingHints: previous } : {}),
          };
        }),
      ),
    });
  }

  async getCarnet(scope: McpScope): Promise<ToolResult> {
    const mistakes = await this.mistakes.list(scope.ownerId);
    return json({
      categories: Object.entries(MISTAKE_CATEGORIES).map(([id, c]) => ({
        id,
        family: MISTAKE_FAMILIES[c.family],
        label: c.label,
        check: c.check,
      })),
      carnet: mistakes
        .filter((m) => m.status === 'active')
        .map((m) => ({ category: m.category, example: m.example, rule: m.rule })),
    });
  }

  /** Propose un indice ; un refus (correction donnée, phrase inconnue…) est renvoyé au modèle. */
  async addHint(scope: McpScope, input: AddHintInput): Promise<ToolResult> {
    const essayId = this.essayIdFor(scope, input.essayId);
    if (scope.review) {
      const { section } = await this.load(scope, essayId);
      if (!sentenceIn(section, input.sentenceId)) {
        return {
          isError: true,
          text: `Indice refusé : la phrase ${input.sentenceId} n'est pas dans la section relue.`,
        };
      }
    }
    try {
      await this.hints.create(scope.ownerId, { ...input, essayId });
      return { text: 'Indice enregistré.' };
    } catch (error) {
      if (error instanceof HttpException) {
        return { isError: true, text: `Indice refusé : ${messageOf(error)}` };
      }
      throw error;
    }
  }
}

function outlineEntry(section: Section, index: number) {
  const texts = section.paragraphs.flatMap((p) => p.sentences.map((s) => sentenceText(s)));
  return {
    sectionId: section.id,
    title: section.title || `Section ${index + 1} (sans titre)`,
    paragraphs: section.paragraphs.length,
    wordCount: texts.reduce((n, t) => n + words(t), 0),
    beginning: (texts.find((t) => t.trim()) ?? '').trim().slice(0, 120),
  };
}

function sentenceIn(section: Section, sentenceId: string): boolean {
  return section.paragraphs.some((p) => p.sentences.some((s) => s.id === sentenceId));
}

/** Message lisible d'une erreur Nest (texte simple ou corps `{ message }`). */
export function messageOf(error: HttpException): string {
  const body = error.getResponse();
  if (typeof body === 'string') return body;
  const message = (body as { message?: unknown }).message;
  return Array.isArray(message) ? message.join(' ') : String(message ?? error.message);
}
