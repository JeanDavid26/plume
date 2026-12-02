<script lang="ts">
  import { onDestroy } from 'svelte';
  import { resolve } from '$app/paths';
  import { Highlighter } from '@lucide/svelte';
  import type { Editor } from '@tiptap/core';
  import { countWords, newId } from '@plume/shared';
  import { createApi } from '#lib/api/client.js';
  import AppHeader from '#lib/components/AppHeader.svelte';
  import { docToContent, type EssayContent } from '#lib/editor/convert.js';
  import EssayEditor from '#lib/editor/EssayEditor.svelte';
  import { flushSegmentation } from '#lib/editor/plugins/sentences.js';
  import { formatWordCount, UNTITLED } from '#lib/format.js';
  import { draftStore } from '#lib/sync/drafts.js';
  import { EssaySync } from '#lib/sync/essay-sync.svelte.js';
  import SaveIndicator from '#lib/sync/SaveIndicator.svelte';

  let {
    essayId,
    data,
  }: {
    essayId: string;
    data: { title: string; base: EssayContent; initial: EssayContent; offline: boolean };
  } = $props();
  const title = $derived(data.title || UNTITLED);

  let showSentences = $state(false);
  let wordCount = $state(0);
  let editor = $state.raw<Editor>();

  /** Contenu courant, après segmentation des paragraphes en attente. */
  function readContent() {
    if (!editor) throw new Error('Éditeur non initialisé');
    flushSegmentation(editor.view, newId);
    return docToContent(editor.state.doc);
  }

  // svelte-ignore state_referenced_locally
  const sync = new EssaySync({
    essayId,
    title: data.title,
    api: createApi(),
    store: draftStore(),
    base: data.base,
    getContent: readContent,
  });
  // svelte-ignore state_referenced_locally
  if (data.offline) sync.status = 'offline';

  function onchange(e: Editor) {
    wordCount = countWords(e.state.doc.textBetween(0, e.state.doc.content.size, ' ', ' '));
    sync.markDirty();
  }

  function onready(e: Editor) {
    onchange(e);
    // Brouillon local plus récent que le serveur, ou section complétée à l'ouverture
    if (sync.hasUnsavedChanges || data.offline) void sync.flush();
  }

  // Quitter la page ou l'onglet : on enregistre sans attendre le minuteur
  const flushNow = () => {
    if (editor && sync.hasUnsavedChanges) void sync.flush();
  };
  function onvisibilitychange() {
    if (document.visibilityState === 'hidden') flushNow();
  }

  onDestroy(() => {
    flushNow();
    sync.dispose();
  });
</script>

<svelte:window onbeforeunload={flushNow} />
<svelte:document {onvisibilitychange} />

<div class="flex h-screen flex-col">
  <AppHeader>
    {#snippet breadcrumb()}
      <a href={resolve('/')} class="hover:text-ink">Essais</a>
      <span class="text-ink-faint">/</span>
      <span class="text-ink truncate">{title}</span>
    {/snippet}
    {#snippet actions()}
      <SaveIndicator status={sync.status} errorMessage={sync.errorMessage} />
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
        <EssayEditor
          initialContent={data.initial}
          {showSentences}
          bind:editor
          {onchange}
          {onready}
        />
      </div>
    </div>
  </main>

  <footer class="text-ink-faint pointer-events-none fixed right-6 bottom-5 text-xs">
    {formatWordCount(wordCount)}
  </footer>
</div>
