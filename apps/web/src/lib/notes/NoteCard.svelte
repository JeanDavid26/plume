<script lang="ts">
  import { LinkBroken, Trash2 } from '@lucide/svelte';
  import type { Note } from '@plume/shared';
  import { formatRelativeDate } from '../format.js';
  import { ORPHAN_LABELS, TARGET_LABELS } from './labels.js';
  import { renderMarkdown } from './markdown.js';

  let {
    note,
    orphan,
    liveText,
    editing = $bindable(false),
    onchange,
    onremove,
    onhover,
    ongoto,
  }: {
    note: Note;
    orphan: boolean;
    /** Texte actuel de la cible (undefined si elle a disparu). */
    liveText: string | undefined;
    editing?: boolean;
    onchange: (body: string) => void;
    onremove: () => void;
    onhover: (on: boolean) => void;
    ongoto: () => void;
  } = $props();

  let textarea = $state<HTMLTextAreaElement>();
  let confirmDelete = $state(false);
  const context = $derived(liveText ?? note.target.excerpt ?? '');

  $effect(() => {
    if (editing && textarea) {
      textarea.focus();
      autosize();
    }
  });

  function autosize() {
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      editing = false;
    }
  }
</script>

<article
  class={[
    'group bg-surface-raised rounded-md border p-3',
    orphan ? 'border-line border-dashed' : 'border-line',
  ]}
  onmouseenter={() => onhover(true)}
  onmouseleave={() => onhover(false)}
  data-note={note.id}
>
  <header class="mb-2 flex items-start gap-2">
    <button
      type="button"
      onclick={ongoto}
      disabled={orphan || note.target.kind === 'essay'}
      title={orphan ? 'La cible de cette note n’existe plus' : 'Aller au texte'}
      class="min-w-0 flex-1 text-left disabled:cursor-default"
    >
      <span class="text-ink-faint flex items-center gap-1 text-[11px] tracking-wide uppercase">
        {#if orphan}<LinkBroken size={11} />{/if}
        {orphan ? ORPHAN_LABELS[note.target.kind] : TARGET_LABELS[note.target.kind]}
      </span>
      {#if note.origin.type === 'savedForLater'}
        <span class="text-ink-faint mt-1 block text-[11px]">
          Mis de côté depuis {note.origin.fromKind === 'sentence' ? 'une phrase' : 'un paragraphe'}
        </span>
      {/if}
      {#if context && note.target.kind !== 'essay'}
        <span class="text-ink-muted mt-1 line-clamp-2 text-xs italic">« {context} »</span>
      {/if}
    </button>
    {#if confirmDelete}
      <span class="flex shrink-0 items-center gap-1 text-xs">
        <button type="button" class="text-danger hover:underline" onclick={onremove}>
          Supprimer
        </button>
        <button
          type="button"
          class="text-ink-muted hover:underline"
          onclick={() => (confirmDelete = false)}
        >
          Annuler
        </button>
      </span>
    {:else}
      <button
        type="button"
        aria-label="Supprimer la note"
        title="Supprimer la note"
        onclick={() => (confirmDelete = true)}
        class="text-ink-faint hover:bg-danger-soft hover:text-danger grid size-6 shrink-0 place-items-center rounded opacity-0 group-hover:opacity-100 focus:opacity-100"
      >
        <Trash2 size={13} />
      </button>
    {/if}
  </header>

  {#if editing}
    <textarea
      bind:this={textarea}
      value={note.body}
      oninput={(e) => {
        onchange(e.currentTarget.value);
        autosize();
      }}
      onblur={() => (editing = false)}
      {onkeydown}
      rows="2"
      aria-label="Texte de la note (markdown)"
      placeholder="Écrivez votre note (markdown simple)…"
      class="border-line bg-chrome text-ink focus:border-accent w-full resize-none rounded border px-2 py-1.5 text-sm leading-relaxed outline-none"
    ></textarea>
  {:else}
    <button
      type="button"
      onclick={() => (editing = true)}
      class="note-body block w-full text-left text-sm leading-relaxed"
      title="Modifier la note"
    >
      {#if note.body.trim()}
        <!-- Rendu sûr : le markdown est échappé avant transformation (voir markdown.ts) -->
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        {@html renderMarkdown(note.body)}
      {:else}
        <span class="text-ink-faint italic">Note vide, cliquez pour écrire</span>
      {/if}
    </button>
  {/if}

  <footer class="text-ink-faint mt-2 text-[11px]">{formatRelativeDate(note.updatedAt)}</footer>
</article>
