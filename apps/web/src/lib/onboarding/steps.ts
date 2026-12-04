import { FileText, LayoutGrid, ListTree, PenLine } from '@lucide/svelte';

/**
 * Présentation de bienvenue : les 4 étapes de la méthode, chacune liée à son mode.
 * Textes repris du guide (lib/guide/content.ts), en plus court.
 */
export interface OnboardingStep {
  label: string;
  objective: string;
  /** Ce qu'on fait dans Plume à cette étape. */
  how: string;
  /** Où trouver le mode. */
  where: string;
  icon: typeof ListTree;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    label: 'Plan',
    objective: 'Construire l’argument avant le texte.',
    how: 'Une section par grande partie, une idée par paragraphe. Le plan se réorganise en glissant les paragraphes.',
    where: 'Dans un essai : premier bouton du rail de gauche.',
    icon: ListTree,
  },
  {
    label: 'Premier jet',
    objective: 'Sortir les idées, sans juger.',
    how: 'On écrit en plein écran, sans corriger. Le premier jet a le droit d’être mauvais : une idée nouvelle va dans une note.',
    where: 'Ctrl+Alt+P, ou le deuxième bouton du rail de gauche.',
    icon: FileText,
  },
  {
    label: 'Réécriture',
    objective: 'Rendre chaque phrase claire du premier coup.',
    how: 'Phrase par phrase, tu écris d’autres versions puis tu gardes la meilleure. Les variantes restent disponibles.',
    where: 'Ctrl+Alt+W, ou le troisième bouton du rail de gauche.',
    icon: PenLine,
  },
  {
    label: 'Réorganisation',
    objective: 'Mettre l’information dans l’ordre où le lecteur en a besoin.',
    how: 'Les paragraphes deviennent des cartes : l’essentiel d’abord, le contexte ensuite. On les déplace en les glissant.',
    where: 'Ctrl+Alt+R, ou le quatrième bouton du rail de gauche.',
    icon: LayoutGrid,
  },
];
