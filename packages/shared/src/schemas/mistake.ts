import { z } from 'zod';
import { EssayId, IsoDate, MistakeId, OwnerIdSchema } from './common.js';

/**
 * Catégories d'erreurs, reprises de docs/methode.md (qui fait référence). Communes au
 * guide, au carnet d'erreurs et, plus tard, à l'aide de l'IA : les IDs ne changent pas
 * une fois utilisés.
 */
export const MISTAKE_FAMILIES = {
  langue: 'Langue',
  clarte: 'Clarté',
  structure: 'Structure',
} as const;
export type MistakeFamily = keyof typeof MISTAKE_FAMILIES;

export interface MistakeCategoryInfo {
  family: MistakeFamily;
  label: string;
  /** Ce qu'on vérifie. */
  check: string;
}

export const MISTAKE_CATEGORIES = {
  'infinitif-participe': {
    family: 'langue',
    label: 'Infinitif ou participe',
    check: '-er ou -é : « j’ai cloné », « le but est de modifier ».',
  },
  'accord-nombre': {
    family: 'langue',
    label: 'Accord en nombre',
    check: 'Pluriels des noms, adjectifs et participes.',
  },
  'accord-genre': {
    family: 'langue',
    label: 'Accord en genre',
    check: 'Féminins des adjectifs et participes.',
  },
  conjugaison: {
    family: 'langue',
    label: 'Conjugaison',
    check: 'Terminaisons, accord du verbe avec son sujet.',
  },
  negation: { family: 'langue', label: 'Négation', check: '« ne » présent dans les négations.' },
  homophone: {
    family: 'langue',
    label: 'Homophones',
    check: 'a/à, et/est, ce/se, ou/où, leur/leurs…',
  },
  orthographe: {
    family: 'langue',
    label: 'Orthographe d’usage',
    check: 'Mots mal orthographiés.',
  },
  ponctuation: {
    family: 'langue',
    label: 'Ponctuation',
    check: 'Virgules, deux-points, espaces avant « ; : ! ? ».',
  },
  registre: {
    family: 'langue',
    label: 'Registre',
    check: 'Oral ou familier dans un texte qui ne l’est pas.',
  },
  'phrase-longue': {
    family: 'clarte',
    label: 'Phrase surchargée',
    check: 'Plusieurs idées dans une phrase.',
  },
  'sujet-verbe': {
    family: 'clarte',
    label: 'Sujet et verbe éloignés',
    check: 'Le lecteur attend trop longtemps de savoir qui fait quoi.',
  },
  abstrait: {
    family: 'clarte',
    label: 'Formulation abstraite',
    check: 'Nom abstrait là où un verbe ou un mot concret suffit.',
  },
  passif: { family: 'clarte', label: 'Voix passive', check: 'Passif qui cache qui agit.' },
  redondance: {
    family: 'clarte',
    label: 'Mots inutiles',
    check: 'Répétitions, tics, formules creuses.',
  },
  jargon: {
    family: 'clarte',
    label: 'Jargon',
    check: 'Terme que le lecteur ne connaît pas, sans explication.',
  },
  ambiguite: {
    family: 'clarte',
    label: 'Ambiguïté',
    check: 'Pronom ou phrase qui admet deux lectures.',
  },
  'idees-multiples': {
    family: 'structure',
    label: 'Paragraphe à plusieurs idées',
    check: 'Le paragraphe ne se résume pas en une phrase.',
  },
  'idee-absente': {
    family: 'structure',
    label: 'Idée principale absente',
    check: 'Le paragraphe ne dit pas clairement ce qu’il affirme.',
  },
  'essentiel-enfoui': {
    family: 'structure',
    label: 'Essentiel enfoui',
    check: 'Demande ou conclusion loin du début.',
  },
  transition: {
    family: 'structure',
    label: 'Transition manquante',
    check: 'Le lien entre deux paragraphes n’est pas dit.',
  },
  'ecart-plan': {
    family: 'structure',
    label: 'Écart au plan',
    check: 'Le texte ne dit pas ce que le plan annonçait.',
  },
} as const satisfies Record<string, MistakeCategoryInfo>;

export type MistakeCategory = keyof typeof MISTAKE_CATEGORIES;
export const MistakeCategory = z.enum(
  Object.keys(MISTAKE_CATEGORIES) as [MistakeCategory, ...MistakeCategory[]],
);

export const MISTAKE_TEXT_MAX = 2000;

export const MistakeStatus = z.enum(['active', 'learned']);
export type MistakeStatus = z.infer<typeof MistakeStatus>;

/** Une entrée du carnet d'erreurs : une erreur récurrente, avec un exemple tiré de ses textes. */
export const Mistake = z.object({
  id: MistakeId,
  ownerId: OwnerIdSchema,
  category: MistakeCategory,
  /** Le passage fautif, tel qu'écrit. */
  example: z.string().trim().min(1).max(MISTAKE_TEXT_MAX),
  correction: z.string().max(MISTAKE_TEXT_MAX),
  /** La règle, ou un test pour repérer l'erreur seul. */
  rule: z.string().max(MISTAKE_TEXT_MAX),
  /** « active » : à surveiller ; « learned » : acquise, elle ne revient plus. */
  status: MistakeStatus,
  /** Essai d'où vient l'exemple, quand il a été ajouté depuis l'éditeur. */
  essayId: EssayId.optional(),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type Mistake = z.infer<typeof Mistake>;

/** Corps de `PUT /mistakes/:id` (création ou mise à jour idempotente). */
export const UpsertMistakeRequest = Mistake.pick({
  category: true,
  example: true,
  correction: true,
  rule: true,
  status: true,
  essayId: true,
});
export type UpsertMistakeRequest = z.infer<typeof UpsertMistakeRequest>;
