<script lang="ts">
  import type { Snippet } from 'svelte';
  import AppHeader from './AppHeader.svelte';
  import AppSidebar from './AppSidebar.svelte';

  let {
    breadcrumb,
    actions,
    children,
  }: { breadcrumb?: Snippet; actions?: Snippet; children: Snippet } = $props();
</script>

<!-- Pages hors édition : en-tête, barre latérale de navigation, contenu pleine largeur -->
<div class="flex h-screen flex-col">
  <AppHeader {breadcrumb} {actions} showLinks={false} />
  <div class="flex min-h-0 flex-1">
    <AppSidebar />
    <main class="min-w-0 flex-1 overflow-y-auto bg-surface">
      {@render children()}
    </main>
  </div>
</div>
