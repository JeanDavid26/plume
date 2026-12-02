<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import AppHeader from '#lib/components/AppHeader.svelte';
</script>

<div class="flex min-h-screen flex-col">
  <AppHeader />
  <main class="grid flex-1 place-items-center p-6 text-center">
    <div>
      <p class="font-mono text-2xl">{page.status}</p>
      <p class="text-ink-muted mt-2 text-sm">{page.error?.message}</p>
      <a href={resolve('/')} class="text-accent hover:text-accent-hover mt-4 inline-block text-sm">
        Retour aux essais
      </a>
    </div>
  </main>
</div>
