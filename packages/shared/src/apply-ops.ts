import { createSentence } from './essay.js';
import { normalizeRuns, runsEqual } from './runs.js';
import type { Essay, Paragraph, Sentence } from './schemas/essay.js';
import type { EssayOp } from './schemas/ops.js';

/**
 * Applique un lot d'opérations à un essai et renvoie un nouvel essai (l'entrée n'est pas modifiée).
 *
 * Fonction pure, partagée par l'API (dans une transaction) et par le client (pour rejouer
 * sa file locale sur le dernier état connu). Sémantique « last write wins » : une opération
 * qui vise un élément absent est ignorée plutôt que de faire échouer le lot.
 *
 * Les phrases sont retrouvées par ID dans tout l'essai, y compris dans l'état d'avant le lot :
 * une phrase déplacée d'un paragraphe à un autre garde ses variantes, quel que soit l'ordre
 * des `setParagraph` dans le lot.
 */
export function applyOps(essay: Essay, ops: readonly EssayOp[], now: string): Essay {
  const next = structuredClone(essay);

  // Réserve de phrases : état d'avant le lot, mis à jour au fil des opérations
  const pool = new Map<string, Sentence>();
  for (const s of next.sections)
    for (const p of s.paragraphs) for (const st of p.sentences) pool.set(st.id, st);

  const paragraphs = () => {
    const map = new Map<string, Paragraph>();
    for (const s of next.sections) for (const p of s.paragraphs) map.set(p.id, p);
    return map;
  };
  const findSentence = (id: string): Sentence | undefined => {
    for (const s of next.sections) {
      for (const p of s.paragraphs) {
        const found = p.sentences.find((st) => st.id === id);
        if (found) return found;
      }
    }
    return undefined;
  };

  for (const op of ops) {
    switch (op.type) {
      case 'setTitle':
        next.title = op.title;
        break;

      case 'setStructure': {
        const existing = paragraphs();
        const placed = new Set<string>();
        const sectionIds = new Set<string>();
        const sections = [];
        for (const s of op.sections) {
          if (sectionIds.has(s.id)) continue;
          sectionIds.add(s.id);
          const sectionParagraphs: Paragraph[] = [];
          for (const pid of s.paragraphIds) {
            if (placed.has(pid)) continue;
            placed.add(pid);
            sectionParagraphs.push(existing.get(pid) ?? { id: pid, sentences: [] });
          }
          sections.push({ id: s.id, title: s.title, paragraphs: sectionParagraphs });
        }
        next.sections = sections;
        break;
      }

      case 'setParagraph': {
        const paragraph = paragraphs().get(op.paragraphId);
        if (!paragraph) break;
        const seen = new Set<string>();
        const sentences: Sentence[] = [];
        for (const input of op.sentences) {
          if (seen.has(input.id)) continue;
          seen.add(input.id);
          const runs = normalizeRuns(input.runs);
          const known = pool.get(input.id);
          let sentence: Sentence;
          if (known) {
            sentence = structuredClone(known);
            const active = sentence.variants.find((v) => v.id === sentence.activeVariantId);
            if (active && !runsEqual(active.runs, runs)) active.runs = runs;
          } else {
            sentence = createSentence(input.id, runs, now);
          }
          pool.set(sentence.id, sentence);
          sentences.push(sentence);
        }
        paragraph.sentences = sentences;
        break;
      }

      case 'addVariant': {
        const sentence = findSentence(op.sentenceId);
        if (!sentence || sentence.variants.some((v) => v.id === op.variant.id)) break;
        sentence.variants.push({ ...op.variant, runs: normalizeRuns(op.variant.runs) });
        break;
      }

      case 'updateVariant': {
        const variant = findSentence(op.sentenceId)?.variants.find((v) => v.id === op.variantId);
        if (variant) variant.runs = normalizeRuns(op.runs);
        break;
      }

      case 'activateVariant': {
        const sentence = findSentence(op.sentenceId);
        if (sentence?.variants.some((v) => v.id === op.variantId)) {
          sentence.activeVariantId = op.variantId;
        }
        break;
      }

      case 'deleteVariant': {
        const sentence = findSentence(op.sentenceId);
        if (sentence && sentence.activeVariantId !== op.variantId) {
          sentence.variants = sentence.variants.filter((v) => v.id !== op.variantId);
        }
        break;
      }

      case 'saveForLater':
        // Concerne la collection des notes ; le retrait du texte arrive par setParagraph/setStructure.
        break;

      default: {
        const unknown: never = op;
        throw new Error(`Opération inconnue : ${JSON.stringify(unknown)}`);
      }
    }
  }

  next.updatedAt = now;
  return next;
}
