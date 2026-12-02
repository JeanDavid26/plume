<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import AppHeader from '#lib/components/AppHeader.svelte';
</script>

<div class="flex min-h-screen flex-col">
  <AppHeader />
  <main class="grid flex-1 place-items-center p-6 text-center">
    <div>
      <p class="font-title text-2xl font-semibold">{page.status}</p>
      <p class="mt-2 text-sm text-ink-muted">{page.error?.message}</p>
      <a href={resolve('/')} class="mt-4 inline-block text-sm text-accent hover:text-accent-hover">
        Retour aux essais
      </a>
    </div>
  </main>
</div>
