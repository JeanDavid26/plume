<script lang="ts">
  import { resolve } from '$app/paths';
  import { Copy, Pencil, Trash2 } from '@lucide/svelte';
  import type { EssayStage, EssaySummary } from '@plume/shared';
  import IconButton from '#lib/components/IconButton.svelte';
  import { formatRelativeDate, formatWordCount, UNTITLED } from '#lib/format.js';
  import StageSelect from './StageSelect.svelte';

  let {
    essay,
    onrename,
    onstage,
    onduplicate,
    ondelete,
  }: {
    essay: EssaySummary;
    onrename: (title: string) => void;
    onstage: (stage: EssayStage) => void;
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

<!-- Toute la ligne mène à l'essai : le lien du titre est « étiré » sur la ligne (::after),
     l'étape et les actions passent au-dessus. -->
<tr
  class="group relative border-b border-line transition-colors focus-within:bg-surface-hover hover:bg-surface-hover"
>
  <td class="max-w-0 py-3.5 pr-4 pl-8">
    {#if editing}
      <input
        bind:this={input}
        bind:value={draft}
        {onkeydown}
        onblur={commit}
        maxlength={200}
        aria-label="Titre de l’essai"
        class="relative z-10 w-full rounded border border-line bg-chrome px-2 py-0.5 text-sm text-ink outline-none focus:border-accent"
      />
    {:else}
      <a
        href={resolve('/essays/[id]', { id: essay.id })}
        class={[
          "block truncate text-[15px] font-medium after:absolute after:inset-0 after:content-['']",
          essay.title ? 'text-ink' : 'text-ink-faint italic',
        ]}
      >
        {essay.title || UNTITLED}
      </a>
    {/if}
  </td>
  <td class="px-4 py-3.5">
    <span class="relative z-10"><StageSelect stage={essay.stage} onchange={onstage} /></span>
  </td>
  <td class="px-4 py-3.5 text-sm whitespace-nowrap text-ink-muted tabular-nums">
    {formatWordCount(essay.wordCount)}
  </td>
  <td class="px-4 py-3.5 text-sm whitespace-nowrap text-ink-muted">
    {formatRelativeDate(essay.updatedAt)}
  </td>
  <td class="py-3.5 pr-6 pl-2">
    <div
      class="relative z-10 flex justify-end gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
    >
      <IconButton label="Renommer" onclick={startEditing}><Pencil size={15} /></IconButton>
      <IconButton label="Dupliquer" onclick={onduplicate}><Copy size={15} /></IconButton>
      <IconButton label="Supprimer" danger onclick={ondelete}><Trash2 size={15} /></IconButton>
    </div>
  </td>
</tr>
