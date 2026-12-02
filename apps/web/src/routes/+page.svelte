<script lang="ts">
  import { onMount } from 'svelte';
  import { describeHealth, fetchHealth, type HealthLabel } from '#lib/health.js';

  let label = $state<HealthLabel | 'Vérification…'>('Vérification…');

  onMount(async () => {
    label = describeHealth(await fetchHealth());
  });
</script>

<main class="grid min-h-screen place-items-center">
  <div class="border-line bg-surface rounded-lg border px-10 py-8 text-center">
    <h1 class="font-mono text-2xl tracking-tight">Plume</h1>
    <p class="text-ink-muted mt-2 text-sm">{label}</p>
  </div>
</main>
