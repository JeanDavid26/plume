<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    label,
    onclick,
    danger = false,
    children,
  }: { label: string; onclick: () => void; danger?: boolean; children: Snippet } = $props();
</script>

<button
  type="button"
  aria-label={label}
  title={label}
  {onclick}
  class={[
    'text-ink-muted grid size-7 place-items-center rounded-md transition-colors',
    danger ? 'hover:bg-danger-soft hover:text-danger' : 'hover:bg-surface-hover hover:text-ink',
  ]}
>
  {@render children()}
</button>
