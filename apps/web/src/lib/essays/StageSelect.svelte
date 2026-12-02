<script lang="ts">
  import { ESSAY_STAGE_LABELS, ESSAY_STAGES, type EssayStage } from '@plume/shared';

  let {
    stage,
    onchange,
  }: {
    stage: EssayStage;
    onchange: (stage: EssayStage) => void;
  } = $props();

  // Avancement dans la méthode : 0 au cadrage, 1 une fois terminé
  const progress = $derived(ESSAY_STAGES.indexOf(stage) / (ESSAY_STAGES.length - 1));
</script>

<!-- Pastille : un anneau qui se remplit au fil des étapes, puis le libellé -->
<label
  class={[
    'relative inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs',
    stage === 'done'
      ? 'border-accent/50 bg-accent-soft text-accent'
      : 'border-line text-ink-muted hover:border-ink-faint',
  ]}
>
  <svg viewBox="0 0 16 16" class="size-3.5 -rotate-90" aria-hidden="true">
    <circle
      cx="8"
      cy="8"
      r="6"
      fill="none"
      stroke="currentColor"
      stroke-opacity="0.3"
      stroke-width="2"
    />
    <circle
      cx="8"
      cy="8"
      r="6"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      pathLength="1"
      stroke-dasharray="1"
      stroke-dashoffset={1 - progress}
      class={stage === 'done' ? 'text-accent' : 'text-accent-hover'}
    />
  </svg>
  {ESSAY_STAGE_LABELS[stage]}
  <!-- Le vrai sélecteur, transparent, couvre la pastille : clavier et lecteurs d'écran natifs -->
  <select
    aria-label="Étape"
    value={stage}
    onchange={(e) => onchange(e.currentTarget.value as EssayStage)}
    class="absolute inset-0 cursor-pointer appearance-none opacity-0"
  >
    {#each ESSAY_STAGES as s (s)}
      <option value={s}>{ESSAY_STAGE_LABELS[s]}</option>
    {/each}
  </select>
</label>
