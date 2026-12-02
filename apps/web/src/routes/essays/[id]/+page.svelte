<script lang="ts">
  import { resolve } from '$app/paths';
  import { Highlighter } from '@lucide/svelte';
  import type { Editor } from '@tiptap/core';
  import { countWords } from '@plume/shared';
  import AppHeader from '#lib/components/AppHeader.svelte';
  import { contentFromEssay } from '#lib/editor/convert.js';
  import EssayEditor from '#lib/editor/EssayEditor.svelte';
  import { formatWordCount, UNTITLED } from '#lib/format.js';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  const title = $derived(data.essay.title || UNTITLED);
  // svelte-ignore state_referenced_locally
  const initialContent = contentFromEssay(data.essay);

  let showSentences = $state(false);
  let wordCount = $state(0);
  let editor = $state.raw<Editor>();

  function onchange(e: Editor) {
    wordCount = countWords(e.state.doc.textBetween(0, e.state.doc.content.size, ' ', ' '));
  }
</script>

<svelte:head><title>{title} · Plume</title></svelte:head>

<div class="flex h-screen flex-col">
  <AppHeader>
    {#snippet breadcrumb()}
      <a href={resolve('/')} class="hover:text-ink">Essais</a>
      <span class="text-ink-faint">/</span>
      <span class="text-ink truncate">{title}</span>
    {/snippet}
    {#snippet actions()}
      <span class="text-ink-faint text-xs" title="La sauvegarde automatique arrive à l’étape 5">
        Brouillon non enregistré
      </span>
      <button
        type="button"
        aria-pressed={showSentences}
        title="Afficher les phrases détectées"
        onclick={() => (showSentences = !showSentences)}
        class={[
          'flex items-center gap-1.5 rounded-md px-2 py-1 text-xs',
          showSentences
            ? 'bg-accent-soft text-accent'
            : 'text-ink-muted hover:bg-surface-hover hover:text-ink',
        ]}
      >
        <Highlighter size={14} /> Phrases
      </button>
    {/snippet}
  </AppHeader>

  <main class="min-h-0 flex-1 p-3 pt-0">
    <div class="border-line bg-surface mt-3 h-full overflow-y-auto rounded-lg border">
      <div class="mx-auto max-w-[46rem] px-10 py-12">
        <EssayEditor {initialContent} {showSentences} bind:editor {onchange} />
      </div>
    </div>
  </main>

  <footer class="text-ink-faint pointer-events-none fixed right-6 bottom-5 text-xs">
    {formatWordCount(wordCount)}
  </footer>
</div>
