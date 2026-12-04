<script lang="ts">
  import { page } from '$app/state';
  import EssayWorkspace from '#lib/essays/EssayWorkspace.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<!-- Recréé à chaque essai : éditeur et sauvegarde sont propres à un essai -->
{#key page.params.id}
  <EssayWorkspace essayId={page.params.id!} {data} />
{/key}
