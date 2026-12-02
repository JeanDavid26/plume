<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import favicon from '#lib/assets/favicon.svg';
  import { createApi } from '#lib/api/client.js';
  import { draftStore } from '#lib/sync/drafts.js';
  import { replayDrafts } from '#lib/sync/replay.js';
  import type { LayoutProps } from './$types';

  let { children }: LayoutProps = $props();

  // Brouillons restés en attente (API coupée, onglet fermé…) : renvoyés au démarrage
  // et au retour en ligne. Les essais ouverts gèrent leur propre sauvegarde.
  const replay = () => void replayDrafts(draftStore(), createApi()).catch(() => undefined);
  onMount(replay);
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
  <title>Plume</title>
</svelte:head>
<svelte:window ononline={replay} />

{@render children()}
