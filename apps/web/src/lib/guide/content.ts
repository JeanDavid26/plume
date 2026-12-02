/**
 * Contenu du guide d'écriture, repris de docs/methode.md (qui fait référence : les deux
 * se modifient ensemble). Pas d'exercices : le guide s'applique à ses propres textes.
 */

export type GuideStepId = 'cadrage' | 'outline' | 'produce' | 'rewrite' | 'reorder' | 'relecture';

export interface GuideRule {
  /** Début de la règle mis en avant (facultatif). */
  lead?: string;
  text: string;
}

export interface GuideStep {
  id: GuideStepId;
  /** Libellé court (sélecteur d'étapes). */
  label: string;
  title: string;
  objective: string;
  /** Où l'étape se fait dans Plume (facultatif). */
  where?: string;
  rules: GuideRule[];
  /** Question à se poser avant de passer à l'étape suivante. */
  question?: string;
}

/** Principes de la méthode, avant les étapes. */
export const PRINCIPLES: readonly GuideRule[] = [
  {
    lead: 'Savoir ce qu’on veut dire avant de chercher comment le dire.',
    text: 'La plupart des textes flous viennent d’une idée floue, pas d’un manque de vocabulaire.',
  },
  {
    lead: 'Séparer écrire et corriger.',
    text: 'Corriger pendant qu’on écrit bloque les deux. Le premier jet a le droit d’être mauvais.',
  },
  {
    lead: 'Écrire pour un lecteur précis.',
    text: 'Qui lit, qu’est-ce qu’il sait déjà, qu’est-ce qu’il doit faire ou retenir après ?',
  },
  {
    lead: 'Apprendre de ses propres erreurs.',
    text: 'Une règle lue s’oublie ; une erreur qu’on voit revenir dans ses textes ne s’oublie pas.',
  },
  {
    lead: 'L’aide pointe, elle ne réécrit pas.',
    text: 'Toute correction est faite par l’auteur, sinon il n’apprend rien.',
  },
];

export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    id: 'cadrage',
    label: 'Cadrage',
    title: 'Avant de commencer : le cadrage',
    objective: 'Savoir pour qui on écrit et ce qu’on veut dire, avant de chercher comment le dire.',
    where: 'Dans une note de l’essai (Alt+Maj+N).',
    rules: [
      { lead: 'Lecteur :', text: 'à qui j’écris, et qu’est-ce qu’il sait déjà du sujet ?' },
      { lead: 'Message :', text: 'ce que je veux dire, en une phrase.' },
      {
        lead: 'Effet attendu :',
        text: 'ce que le lecteur doit faire, décider ou retenir après la lecture.',
      },
      {
        text: 'Si le message ne tient pas en une phrase, le texte n’est pas encore prêt à être écrit : c’est le plan qui doit le clarifier.',
      },
    ],
    question: 'Mon message tient-il en une phrase ?',
  },
  {
    id: 'outline',
    label: 'Plan',
    title: 'Plan',
    objective: 'Construire l’argument avant le texte.',
    where: 'Mode Plan, rail de gauche.',
    rules: [
      {
        lead: 'Une idée par paragraphe.',
        text: 'Le résumé de chaque paragraphe tient en une phrase.',
      },
      {
        lead: 'Le résumé est une affirmation, pas un thème :',
        text: '« Le rôle résident manque côté pro » plutôt que « Les rôles ».',
      },
      { text: 'Les sections regroupent des paragraphes qui servent la même partie de l’argument.' },
      {
        text: 'L’ordre suit le raisonnement du lecteur, pas l’ordre dans lequel les idées sont venues.',
      },
    ],
    question: 'Si je ne lis que les résumés, est-ce que je comprends le message ?',
  },
  {
    id: 'produce',
    label: 'Premier jet',
    title: 'Premier jet',
    objective: 'Sortir les idées, sans juger.',
    where: 'Mode Produce : Ctrl+Alt+P, plein écran.',
    rules: [
      {
        lead: 'Ne pas corriger pendant le jet :',
        text: 'ni orthographe, ni tournure. On avance.',
      },
      {
        lead: 'Suivre le plan,',
        text: 'paragraphe par paragraphe. Une idée nouvelle va dans une note, pas dans le texte.',
      },
      {
        lead: 'Un doute se marque et se laisse',
        text: '(mot, fait à vérifier, transition) : [?], ou une note sur la phrase.',
      },
      { text: 'Écrire comme on l’expliquerait à voix haute au lecteur.' },
    ],
    question: 'Ai-je couvert tout le plan ?',
  },
  {
    id: 'rewrite',
    label: 'Réécriture',
    title: 'Réécriture',
    objective: 'Rendre chaque phrase claire du premier coup.',
    where: 'Mode Réécriture : Ctrl+Alt+W, variantes de phrase.',
    rules: [
      {
        lead: 'Une phrase, une idée.',
        text: 'Une phrase qui enchaîne deux idées avec « et », « donc » ou une virgule se coupe en deux.',
      },
      {
        lead: 'Sujet et verbe proches,',
        text: 'et le sujet tôt dans la phrase. Le lecteur cherche d’abord qui fait quoi.',
      },
      {
        lead: 'Concret plutôt qu’abstrait :',
        text: '« les résidents ne voient pas l’alerte » plutôt que « une problématique de visibilité de l’information ».',
      },
      { lead: 'Voix active', text: 'quand on sait qui agit.' },
      {
        lead: 'Couper ce qui n’apporte rien :',
        text: '« en fait », « au niveau de », « il est important de noter que ».',
      },
      { lead: 'Un pronom renvoie à un seul nom possible.', text: '' },
      {
        lead: 'Deux variantes au moins pour les phrases importantes',
        text: '(la première d’un message, une demande, une conclusion), puis choisir.',
      },
      { lead: 'Relire à voix haute :', text: 'là où on bute, le lecteur butera.' },
    ],
    question: 'Un lecteur pressé comprend-il chaque phrase du premier coup ?',
  },
  {
    id: 'reorder',
    label: 'Réorganisation',
    title: 'Réorganisation',
    objective: 'Mettre l’information dans l’ordre où le lecteur en a besoin.',
    where: 'Mode Réorganisation : Ctrl+Alt+R.',
    rules: [
      {
        lead: 'L’essentiel d’abord.',
        text: 'Dans un message, la demande ou la conclusion est dans les deux premières lignes ; le contexte vient après.',
      },
      {
        lead: 'Du connu vers le nouveau :',
        text: 'une phrase commence par ce que le lecteur sait déjà et finit sur l’information nouvelle.',
      },
      {
        lead: 'Chaque paragraphe s’ouvre sur son idée',
        text: '(la phrase du plan), le reste la développe.',
      },
      {
        lead: 'Les transitions disent le lien',
        text: 'entre deux paragraphes (cause, opposition, conséquence, exemple). S’il n’y a pas de lien, l’un des deux est peut-être en trop.',
      },
    ],
    question: 'L’essentiel est-il dans les deux premières lignes ?',
  },
  {
    id: 'relecture',
    label: 'Relecture',
    title: 'Relecture finale',
    objective: 'Une passe par type de problème, pas tout à la fois.',
    rules: [
      { lead: 'Structure :', text: 'la question de sortie du plan, relue sur le texte fini.' },
      { lead: 'Clarté :', text: 'les phrases où l’on bute à voix haute.' },
      { lead: 'Langue :', text: 'les catégories de son carnet d’erreurs, une par une.' },
    ],
  },
];
