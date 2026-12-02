<script lang="ts">
  import { page } from '$app/state';
  import EssayWorkspace from '#lib/essays/EssayWorkspace.svelte';
  import { UNTITLED } from '#lib/format.js';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.title || UNTITLED} · Plume</title></svelte:head>

<!-- Recréé à chaque essai : éditeur et sauvegarde sont propres à un essai -->
{#key page.params.id}
  <EssayWorkspace essayId={page.params.id!} {data} />
{/key}
