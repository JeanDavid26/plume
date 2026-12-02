<script lang="ts">
  import { resolve } from '$app/paths';
  import { Copy, FileText, Pencil, Trash2 } from '@lucide/svelte';
  import type { EssaySummary } from '@plume/shared';
  import IconButton from '#lib/components/IconButton.svelte';
  import { formatRelativeDate, formatWordCount, UNTITLED } from '#lib/format.js';

  let {
    essay,
    onrename,
    onduplicate,
    ondelete,
  }: {
    essay: EssaySummary;
    onrename: (title: string) => void;
    onduplicate: () => void;
    ondelete: () => void;
  } = $props();

  let editing = $state(false);
  let draft = $state('');
  let input = $state<HTMLInputElement>();

  $effect(() => {
    if (editing) input?.select();
  });

  function startEditing() {
    draft = essay.title;
    editing = true;
  }

  function commit() {
    if (!editing) return;
    editing = false;
    onrename(draft);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') commit();
    if (event.key === 'Escape') editing = false;
  }
</script>

<!-- Toute la carte mène à l'essai : le lien du titre est « étiré » sur la carte (::after),
     les boutons d'action passent au-dessus. -->
<li
  class="group relative flex items-center gap-4 rounded-lg border border-line bg-surface-raised px-4 py-3.5 transition-colors focus-within:border-accent/50 focus-within:bg-surface-hover hover:border-accent/50 hover:bg-surface-hover"
>
  <span
    class="grid size-10 shrink-0 place-items-center rounded-md bg-accent-soft text-accent"
    aria-hidden="true"
  >
    <FileText size={18} />
  </span>
  <div class="min-w-0 flex-1">
    {#if editing}
      <input
        bind:this={input}
        bind:value={draft}
        {onkeydown}
        onblur={commit}
        maxlength={200}
        aria-label="Titre de l’essai"
        class="w-full rounded border border-line bg-chrome px-2 py-0.5 text-sm text-ink outline-none focus:border-accent"
      />
    {:else}
      <a
        href={resolve('/essays/[id]', { id: essay.id })}
        class={[
          "block truncate text-[15px] font-medium after:absolute after:inset-0 after:rounded-lg after:content-['']",
          essay.title ? 'text-ink' : 'text-ink-faint italic',
        ]}
      >
        {essay.title || UNTITLED}
      </a>
    {/if}
    <p class="mt-1 text-xs text-ink-muted">
      {formatWordCount(essay.wordCount)} · modifié {formatRelativeDate(essay.updatedAt)}
    </p>
  </div>

  <div
    class="relative z-10 flex gap-0.5 opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
  >
    <IconButton label="Renommer" onclick={startEditing}><Pencil size={15} /></IconButton>
    <IconButton label="Dupliquer" onclick={onduplicate}><Copy size={15} /></IconButton>
    <IconButton label="Supprimer" danger onclick={ondelete}><Trash2 size={15} /></IconButton>
  </div>
</li>
