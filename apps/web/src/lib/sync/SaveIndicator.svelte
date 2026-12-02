<script lang="ts">
  import { Check, CloudOff, LoaderCircle, TriangleAlert } from '@lucide/svelte';
  import type { SaveStatus } from './essay-sync.svelte.js';

  let { status, errorMessage }: { status: SaveStatus; errorMessage: string | null } = $props();

  const labels: Record<SaveStatus, string> = {
    saved: 'Enregistré',
    dirty: 'Modifications en cours',
    saving: 'Enregistrement…',
    offline: 'Hors ligne, gardé localement',
    error: 'Erreur d’enregistrement',
  };
</script>

<span
  role="status"
  aria-live="polite"
  data-status={status}
  title={status === 'error' || status === 'offline' ? (errorMessage ?? undefined) : undefined}
  class={[
    'flex items-center gap-1.5 text-xs',
    status === 'error' ? 'text-danger' : status === 'offline' ? 'text-amber-400' : 'text-ink-faint',
  ]}
>
  {#if status === 'saved'}
    <Check size={13} />
  {:else if status === 'saving' || status === 'dirty'}
    <LoaderCircle size={13} class={status === 'saving' ? 'animate-spin' : ''} />
  {:else if status === 'offline'}
    <CloudOff size={13} />
  {:else}
    <TriangleAlert size={13} />
  {/if}
  {labels[status]}
</span>
