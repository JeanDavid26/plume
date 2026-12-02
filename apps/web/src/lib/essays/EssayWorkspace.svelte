<script lang="ts">
  import { onDestroy } from 'svelte';
  import { resolve } from '$app/paths';
  import { Highlighter } from '@lucide/svelte';
  import type { Editor } from '@tiptap/core';
  import { TextSelection } from '@tiptap/pm/state';
  import { countWords, newId } from '@plume/shared';
  import { createApi } from '#lib/api/client.js';
  import AppHeader from '#lib/components/AppHeader.svelte';
  import { docToContent, type EssayContent } from '#lib/editor/convert.js';
  import EssayEditor from '#lib/editor/EssayEditor.svelte';
  import { flushSegmentation } from '#lib/editor/plugins/sentences.js';
  import { highlightKey, type HighlightTarget } from '#lib/editor/plugins/highlight.js';
  import { outlineOf, type MoveTarget } from '#lib/editor/outline.js';
  import { paragraphsOf } from '#lib/editor/doc-utils.js';
  import { addSection, applyMove, blockTextStart } from '#lib/editor/structure.js';
  import ModeRail, { type Mode } from '#lib/components/ModeRail.svelte';
  import OutlinePanel from '#lib/outline/OutlinePanel.svelte';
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
  /** Incrémenté à chaque modification du document : les vues dérivées se recalculent. */
  let docVersion = $state(0);
  let panel = $state<Mode | null>('outline');

  const outline = $derived.by(() => {
    void docVersion;
    return editor ? outlineOf(editor.state.doc) : [];
  });

  function selectMode(mode: Mode) {
    panel = panel === mode ? null : mode;
  }

  function highlight(target: HighlightTarget | null) {
    if (editor) editor.view.dispatch(editor.state.tr.setMeta(highlightKey, target));
  }

  /** Place le curseur au début du bloc et le fait défiler au centre. */
  function focusBlock(target: HighlightTarget) {
    if (!editor) return;
    const pos = blockTextStart(editor.state, target);
    if (pos === null) return;
    const { state, view } = editor;
    view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos)));
    // Focus synchrone (la commande focus() de TipTap attend la frame suivante, et une
    // frappe immédiate partirait ailleurs)
    view.focus();
    const dom = editor.view.nodeDOM(pos - 1);
    if (dom instanceof HTMLElement) dom.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function move(target: MoveTarget) {
    if (editor) applyMove(target, newId)(editor.state, editor.view.dispatch);
  }

  function newSection() {
    if (!editor) return;
    addSection(newId)(editor.state, editor.view.dispatch);
    editor.view.focus();
  }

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
    docVersion++;
    // Comme côté API : les paragraphes seulement, sans les titres de section
    wordCount = paragraphsOf(e.state.doc).reduce((n, p) => n + countWords(p.node.textContent), 0);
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

  <div class="flex min-h-0 flex-1">
    <ModeRail active={panel} onselect={selectMode} />
    {#if panel === 'outline'}
      <aside
        class="border-line bg-surface my-3 mr-3 w-72 shrink-0 overflow-hidden rounded-lg border"
      >
        <OutlinePanel
          {outline}
          onhover={highlight}
          onfocus={focusBlock}
          onmove={move}
          onadd={newSection}
        />
      </aside>
    {/if}
    <main class="min-h-0 flex-1 py-3 pr-3">
      <div class="border-line bg-surface h-full overflow-y-auto rounded-lg border">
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
  </div>

  <footer class="text-ink-faint pointer-events-none fixed right-6 bottom-5 text-xs">
    {formatWordCount(wordCount)}
  </footer>
</div>
