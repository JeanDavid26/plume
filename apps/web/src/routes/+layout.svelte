<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import favicon from '#lib/assets/favicon.svg';
  import { createApi } from '#lib/api/client.js';
  import { noteOutbox, replayNoteOutbox } from '#lib/notes/outbox.js';
  import { draftStore } from '#lib/sync/drafts.js';
  import { replayDrafts } from '#lib/sync/replay.js';
  import type { LayoutProps } from './$types';

  let { children }: LayoutProps = $props();

  // Brouillons et notes restés en attente (API coupée, onglet fermé…) : renvoyés au
  // démarrage et au retour en ligne. Les essais ouverts gèrent leur propre sauvegarde ;
  // les notes, idempotentes, peuvent être renvoyées par les deux sans risque. Les
  // brouillons d'abord : une note peut viser une phrase qu'ils créent.
  const replay = () => {
    const api = createApi();
    void replayDrafts(draftStore(), api)
      .catch(() => undefined)
      .then(() => replayNoteOutbox(noteOutbox(), api))
      .catch(() => undefined);
  };
  onMount(replay);
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
  <title>Plume</title>
</svelte:head>
<svelte:window ononline={replay} />

{@render children()}
