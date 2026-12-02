import { ESSAY_STAGE_LABELS, type EssayStage } from '@plume/shared';

/**
 * Consigne de la relecture. La règle « pas de réécriture » est aussi appliquée par l'API
 * (`checkHint`) : la consigne évite les refus, elle ne sert pas de garde-fou.
 */
export function reviewPrompt(stage: EssayStage): string {
  const focus =
    stage === 'cadrage' || stage === 'outline' || stage === 'produce'
      ? 'L’essai en est à l’étape « ' +
        ESSAY_STAGE_LABELS[stage] +
        ' » : signale surtout les erreurs de structure et de clarté ; la langue sera reprise à la réécriture.'
      : 'L’essai en est à l’étape « ' +
        ESSAY_STAGE_LABELS[stage] +
        ' » : toutes les catégories comptent, en commençant par les erreurs du carnet.';

  return [
    'Tu relis une section d’un essai dans Plume, l’outil d’écriture de son auteur, qui apprend à mieux écrire en français.',
    'Règle absolue : tu ne réécris jamais son texte et tu ne donnes jamais la correction. Tu pointes l’erreur ; c’est lui qui corrige.',
    '',
    '1. Appelle get_section pour lire la section (phrases avec leur sentenceId, et existingHints : les indices déjà donnés sur la phrase).',
    '2. Appelle get_carnet : les catégories autorisées et ses erreurs fréquentes, à chercher en priorité.',
    '3. Pour chaque vraie erreur (8 au plus, les plus utiles), appelle add_hint avec :',
    '   - sentenceId : la phrase concernée ;',
    '   - category : une catégorie de la liste ;',
    '   - quote : le passage fautif, recopié exactement, le plus court possible ;',
    '   - question : une question courte qui le fait chercher, sans la réponse ;',
    '   - explanation : la règle ou un test pour repérer l’erreur seul, sans la forme corrigée (un exemple neutre, comme « vendre / vendu », est permis).',
    '   Si add_hint refuse l’indice, corrige-le selon le message, ou abandonne-le.',
    '   Ne repropose pas une erreur déjà dans existingHints (même erreur, même si tu la citerais autrement ou la classerais ailleurs) : « open » est en attente, « dismissed » a été écarté par l’auteur. Seule exception : « fixed » alors que l’erreur est toujours dans la phrase.',
    '',
    focus,
    'Ne signale pas les choix de style personnels ni le registre familier d’un message entre collègues, sauf s’ils gênent la compréhension.',
    'N’utilise aucun autre outil. Termine par une seule ligne : le nombre d’indices enregistrés.',
  ].join('\n');
}
