<script lang="ts">
  import { resolve } from '$app/paths';
  import { paragraphText } from '@plume/shared';
  import AppHeader from '#lib/components/AppHeader.svelte';
  import { UNTITLED } from '#lib/format.js';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  const title = $derived(data.essay.title || UNTITLED);
</script>

<svelte:head><title>{title} · Plume</title></svelte:head>

<div class="flex min-h-screen flex-col">
  <AppHeader>
    {#snippet breadcrumb()}
      <a href={resolve('/')} class="hover:text-ink">Essais</a>
      <span class="text-ink-faint">/</span>
      <span class="text-ink truncate">{title}</span>
    {/snippet}
  </AppHeader>

  <main class="flex-1 p-3 pt-0">
    <article class="border-line bg-surface mx-auto mt-3 max-w-3xl rounded-lg border px-10 py-8">
      <!-- Lecture seule : l'éditeur arrive à l'étape suivante -->
      {#each data.essay.sections as section (section.id)}
        {#if section.title}
          <h2 class="mt-6 mb-2 font-mono text-[15px] first:mt-0">{section.title}</h2>
        {/if}
        {#each section.paragraphs as paragraph (paragraph.id)}
          <p class="mb-2 text-[15px] leading-relaxed">{paragraphText(paragraph)}</p>
        {/each}
      {/each}
      <p class="text-ink-faint mt-6 text-xs">L’éditeur arrive à la prochaine étape.</p>
    </article>
  </main>
</div>
