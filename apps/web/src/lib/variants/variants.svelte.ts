import {
  firstVariantId,
  newId,
  normalizeRuns,
  runsToText,
  type Essay,
  type EssayOp,
  type Run,
  type Variant,
} from '@plume/shared';
import type { VariantSets } from '../sync/drafts.js';

export interface VariantView {
  activeVariantId: string;
  variants: Variant[];
}

/** Variantes de chaque phrase d'un essai, telles que renvoyées par l'API. */
export function variantSetsFromEssay(essay: Essay): VariantSets {
  const sets: VariantSets = {};
  for (const section of essay.sections) {
    for (const paragraph of section.paragraphs) {
      for (const s of paragraph.sentences) {
        sets[s.id] = { activeVariantId: s.activeVariantId, variants: s.variants };
      }
    }
  }
  return sets;
}

const nowIso = () => new Date().toISOString();

/** Espaces de fin d'un texte (séparation avec la phrase suivante). */
function trailingSpace(text: string): string {
  return /\s*$/.exec(text)![0];
}

/**
 * Remplace le texte d'une phrase par celui d'une variante en gardant les espaces de fin de
 * la phrase actuelle : une variante saisie sans espace final ne se colle pas à la suivante.
 */
export function runsForActivation(variantRuns: Run[], currentText: string): Run[] {
  const runs = normalizeRuns(variantRuns).map((r) => ({ ...r }));
  // Retire les espaces de fin de la variante…
  while (runs.length) {
    const last = runs[runs.length - 1]!;
    last.text = last.text.replace(/\s+$/, '');
    if (last.text) break;
    runs.pop();
  }
  // … et remet ceux de la phrase actuelle
  const space = trailingSpace(currentText);
  if (space) runs.push({ text: space, marks: [] });
  return normalizeRuns(runs);
}

/**
 * Variantes des phrases, côté client. La variante active n'est pas stockée ici : son texte
 * est celui de l'éditeur (`liveRuns`), qui fait foi. Chaque action renvoie les opérations à
 * transmettre à la sauvegarde (`EssaySync.recordOps`).
 *
 * `$state.raw` : l'objet est remplacé à chaque changement, et reste sérialisable tel quel.
 */
export class SentenceVariants {
  sets = $state.raw<VariantSets>({});

  constructor(initial: VariantSets = {}) {
    this.sets = initial;
  }

  /** Variantes d'une phrase, la variante active portant le texte actuel de l'éditeur. */
  view(sentenceId: string, liveRuns: Run[]): VariantView {
    const set = this.sets[sentenceId];
    if (!set) {
      const id = firstVariantId(sentenceId);
      return { activeVariantId: id, variants: [{ id, runs: liveRuns, createdAt: nowIso() }] };
    }
    return {
      activeVariantId: set.activeVariantId,
      variants: set.variants.map((v) =>
        v.id === set.activeVariantId ? { ...v, runs: liveRuns } : v,
      ),
    };
  }

  count(sentenceId: string): number {
    return this.sets[sentenceId]?.variants.length ?? 1;
  }

  /** Ajoute une variante (vide par défaut) à une phrase. */
  add(sentenceId: string, liveRuns: Run[], runs: Run[] = []): { variant: Variant; ops: EssayOp[] } {
    const variant: Variant = {
      id: newId('variant'),
      runs: normalizeRuns(runs),
      createdAt: nowIso(),
    };
    const current = this.view(sentenceId, liveRuns);
    this.sets = {
      ...this.sets,
      [sentenceId]: {
        activeVariantId: current.activeVariantId,
        variants: [...current.variants, variant],
      },
    };
    return { variant, ops: [{ type: 'addVariant', sentenceId, variant }] };
  }

  /** Modifie le texte d'une variante inactive. */
  update(sentenceId: string, variantId: string, runs: Run[]): EssayOp[] {
    const set = this.sets[sentenceId];
    if (!set || variantId === set.activeVariantId) return [];
    const normalized = normalizeRuns(runs);
    this.sets = {
      ...this.sets,
      [sentenceId]: {
        ...set,
        variants: set.variants.map((v) => (v.id === variantId ? { ...v, runs: normalized } : v)),
      },
    };
    return [{ type: 'updateVariant', sentenceId, variantId, runs: normalized }];
  }

  /**
   * Rend une variante active. L'ancienne variante active garde le texte actuel de l'éditeur ;
   * renvoie le texte à mettre dans l'éditeur à la place de la phrase.
   */
  activate(
    sentenceId: string,
    variantId: string,
    liveRuns: Run[],
  ): { ops: EssayOp[]; runs: Run[] } | null {
    const current = this.view(sentenceId, liveRuns);
    const target = current.variants.find((v) => v.id === variantId);
    if (!target || variantId === current.activeVariantId) return null;
    this.sets = {
      ...this.sets,
      [sentenceId]: { activeVariantId: variantId, variants: current.variants },
    };
    return {
      ops: [{ type: 'activateVariant', sentenceId, variantId }],
      runs: runsForActivation(target.runs, runsToText(liveRuns)),
    };
  }

  /** Supprime une variante inactive (la variante active porte le texte de l'éditeur). */
  remove(sentenceId: string, variantId: string): EssayOp[] {
    const set = this.sets[sentenceId];
    if (!set || variantId === set.activeVariantId) return [];
    if (!set.variants.some((v) => v.id === variantId)) return [];
    this.sets = {
      ...this.sets,
      [sentenceId]: { ...set, variants: set.variants.filter((v) => v.id !== variantId) },
    };
    return [{ type: 'deleteVariant', sentenceId, variantId }];
  }

  snapshot(): VariantSets {
    return this.sets;
  }
}
