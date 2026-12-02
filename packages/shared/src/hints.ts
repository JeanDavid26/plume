import type { CreateHintRequest } from './schemas/hint.js';
import { textSimilarity } from './similarity.js';

/**
 * Garde-fou de l'aide à l'écriture : un indice pointe une erreur, il ne donne jamais la
 * correction. La règle est appliquée par Plume à chaque indice reçu, quel que soit ce que
 * le modèle a produit : un indice refusé n'est pas enregistré, et le message d'erreur
 * explique au modèle quoi changer.
 */

/** Au-delà, la question ou l'explication ressemble à une réécriture de la phrase. */
const SENTENCE_SIMILARITY_MAX = 0.55;
/** Au-delà, un mot absent de la phrase ressemble trop à un mot du passage : une correction. */
const WORD_SIMILARITY_MAX = 0.6;
const MIN_WORD_LENGTH = 4;

const QUOTED = /«\s*([^»]+?)\s*»|“([^”]+)”|"([^"]+)"/g;

const words = (text: string): string[] =>
  (text.toLocaleLowerCase().match(/[\p{L}’'-]+/gu) ?? []).filter(
    (w) => w.length >= MIN_WORD_LENGTH,
  );

/** Erreurs de l'indice (vide : accepté). `sentence` est le texte actuel de la phrase visée. */
export function checkHint(hint: CreateHintRequest, sentence: string): string[] {
  const errors: string[] = [];
  const quote = hint.quote.trim();
  if (!sentence.includes(quote)) {
    errors.push(
      'Le passage cité (quote) doit être recopié tel quel depuis la phrase, sans le modifier.',
    );
  }

  const sentenceWords = new Set(words(sentence));
  const quoteWords = words(quote);
  const lowerSentence = sentence.toLocaleLowerCase();

  for (const [field, text] of [
    ['question', hint.question],
    ['explanation', hint.explanation],
  ] as const) {
    if (sentence.length >= 20 && textSimilarity(text, sentence) >= SENTENCE_SIMILARITY_MAX) {
      errors.push(
        `${field} ressemble à une réécriture de la phrase : pose une question, sans reformuler.`,
      );
      continue;
    }
    // Une citation absente de la phrase et proche du passage : c'est la forme corrigée
    for (const match of text.matchAll(QUOTED)) {
      const cited = (match[1] ?? match[2] ?? match[3] ?? '').trim();
      if (
        cited &&
        !lowerSentence.includes(cited.toLocaleLowerCase()) &&
        textSimilarity(cited, quote) >= 0.5
      ) {
        errors.push(
          `${field} cite une forme corrigée (« ${cited} ») : ne donne pas la correction.`,
        );
      }
    }
    // Un mot absent de la phrase, presque identique à un mot du passage : idem
    for (const word of new Set(words(text))) {
      if (sentenceWords.has(word)) continue;
      const near = quoteWords.find(
        (q) => q !== word && textSimilarity(word, q) >= WORD_SIMILARITY_MAX,
      );
      if (near) {
        errors.push(
          `${field} contient « ${word} », une correction de « ${near} » : ne donne pas la forme corrigée.`,
        );
      }
    }
  }
  return [...new Set(errors)];
}
