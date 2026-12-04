<script lang="ts">
  import type { Run } from '@plume/shared';

  /** Texte formaté (gras, italique, souligné) tel qu'il est dans l'éditeur. */
  let { runs }: { runs: readonly Run[] } = $props();
</script>

{#snippet marked(text: string, marks: readonly string[])}
  {#if marks.includes('bold')}<strong class="font-semibold">
      {@render marked(
        text,
        marks.filter((m) => m !== 'bold'),
      )}
    </strong>{:else if marks.includes('italic')}<em>
      {@render marked(
        text,
        marks.filter((m) => m !== 'italic'),
      )}
    </em>{:else if marks.includes('underline')}<u>{text}</u>{:else}{text}{/if}
{/snippet}

{#each runs as run, i (i)}{@render marked(run.text, run.marks)}{/each}
