import type { UpsertMistakeRequest } from './schemas/mistake.js';

type StarterMistake = UpsertMistakeRequest & { id: string };

const STARTERS: Omit<StarterMistake, 'status'>[] = [
  {
    id: 'er_starter000001',
    category: 'infinitif-participe',
    example: 'j’ai cloner ; ça a marcher ; le but est de modifié ; il faut juste supprimé',
    correction: 'j’ai cloné ; ça a marché ; de modifier ; supprimer',
    rule: 'Remplacer par « vendre » / « vendu ». « J’ai vendu » → -é. « Le but est de vendre » → -er.',
  },
  {
    id: 'er_starter000002',
    category: 'conjugaison',
    example: 'fait moi un résumé ; fait la branche ; fait rien',
    correction: 'fais-moi ; fais la branche ; ne fais rien',
    rule: 'L’impératif à « tu » se termine comme le présent : « tu fais » → fais. « Fait » est le participe (« c’est fait »).',
  },
  {
    id: 'er_starter000003',
    category: 'homophone',
    example: 'un installateur qui à le pro read ; le dev à bien marché ; à été lancé',
    correction: 'qui a ; a bien marché ; a été lancée',
    rule: 'Remplacer par « avait ». Si ça marche, c’est le verbe a, sans accent.',
  },
  {
    id: 'er_starter000004',
    category: 'conjugaison',
    example: 'avant qu’on est validé ; pour que tu es les accès ; il faut qu’il est un rôle',
    correction: 'qu’on ait validé ; que tu aies ; qu’il ait',
    rule: 'Après « que », « avant que », « pour que », « il faut que » : c’est le subjonctif. Pour « avoir » : que j’aie, que tu aies, qu’il ait.',
  },
  {
    id: 'er_starter000005',
    category: 'homophone',
    example:
      'mon postman ce trouve ; ce qu’il ce passe ; qu’elle est la partie ; tous ça ; regarde la mr est prends',
    correction: 'se trouve ; ce qui se passe ; quelle est ; tout ça ; et prends',
    rule: 'se devant un verbe pronominal (se trouver) ; quelle devant un nom ; tout ça au singulier ; et = « et puis ».',
  },
  {
    id: 'er_starter000006',
    category: 'accord-nombre',
    example: 'les deux autres ticket ; deux type de bouton ; les case ; aux owner',
    correction: 'tickets ; types ; cas ; owners',
    rule: 'Un déterminant pluriel (les, des, deux, ces, aux) → le nom prend un s.',
  },
  {
    id: 'er_starter000007',
    category: 'accord-genre',
    example: 'l’initialisation a été lancé ; des tickets qui sont rattaché',
    correction: 'lancée ; rattachés',
    rule: 'Avec « être », le participe s’accorde avec le sujet : chercher qui « a été » quoi.',
  },
  {
    id: 'er_starter000008',
    category: 'negation',
    example: 'je sais pas ; c’est pas ; il y a pas ; je connais pas',
    correction: 'je ne sais pas ; ce n’est pas',
    rule: 'Normal à l’oral et dans un chat. Dans un texte relu (mail, ticket, doc) : chaque « pas » a son « ne ».',
  },
  {
    id: 'er_starter000009',
    category: 'phrase-longue',
    example:
      'il faut juste supprimé les rôle permanent pro read (et pro full perma si il y en a des tous les autres installer…',
    correction: 'une phrase par idée',
    rule: 'Si la phrase dépasse deux lignes, chercher les « et », « donc », « mais » qui enchaînent une nouvelle idée, et couper là.',
  },
  {
    id: 'er_starter000010',
    category: 'redondance',
    example: 'en gros ; du coup ; mtn ; en fait ; bon ; alors',
    correction: 'à supprimer, ou un vrai lien : donc, ainsi, en résumé',
    rule: 'Dans un texte relu, supprimer « en gros », « du coup », « en fait ». Si la phrase perd son sens, remplacer par un vrai lien.',
  },
];

/**
 * Carnet de départ : les erreurs récurrentes relevées dans mes messages (décembre 2026),
 * par ordre de priorité. Repris du carnet de docs/methode.md. Les IDs sont fixes : un
 * second import ne crée pas de doublon.
 */
export const STARTER_MISTAKES: readonly StarterMistake[] = STARTERS.map((m) => ({
  ...m,
  status: 'active',
}));
