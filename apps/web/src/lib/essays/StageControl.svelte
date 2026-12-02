<script lang="ts">
  import { ChevronRight } from '@lucide/svelte';
  import { ESSAY_STAGE_LABELS, nextStage, type EssayStage } from '@plume/shared';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import { GUIDE_STEPS } from '#lib/guide/content.js';
  import StageSelect from './StageSelect.svelte';

  let { stage, onchange }: { stage: EssayStage; onchange: (stage: EssayStage) => void } = $props();

  const next = $derived(nextStage(stage));
  // Question de sortie de l'étape en cours (guide) : on se la pose avant d'avancer
  const question = $derived(GUIDE_STEPS.find((s) => s.id === stage)?.question);
  let confirmOpen = $state(false);

  function advance() {
    if (!next) return;
    if (question) confirmOpen = true;
    else onchange(next);
  }
</script>

<div class="flex items-center gap-1">
  <StageSelect {stage} {onchange} />
  {#if next}
    <button
      type="button"
      onclick={advance}
      title={`Passer à l’étape suivante : ${ESSAY_STAGE_LABELS[next]}`}
      class="flex items-center gap-0.5 rounded-md px-1.5 py-1 text-xs text-ink-muted hover:bg-surface-hover hover:text-ink"
    >
      Étape suivante <ChevronRight size={13} />
    </button>
  {/if}
</div>

{#if next && question}
  <ConfirmDialog
    bind:open={confirmOpen}
    title={`Passer à « ${ESSAY_STAGE_LABELS[next]} » ?`}
    message={`Avant de passer à la suite : ${question}`}
    confirmLabel="Oui, j’avance"
    cancelLabel="Pas encore"
    onconfirm={() => onchange(next)}
  />
{/if}
