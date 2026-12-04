<script lang="ts">
  import { resolve } from '$app/paths';
  import { KeyRound, LogOut, Sparkles } from '@lucide/svelte';
  import { onboarding } from '#lib/onboarding/onboarding.svelte.js';
  import { createApi } from '#lib/api/client.js';
  import { forgetSession, session } from '#lib/auth/session.svelte.js';

  let open = $state(false);
  let busy = $state(false);
  let failedAvatar = $state(false);
  let root = $state<HTMLElement>();

  const user = $derived(session.user);
  const initial = $derived((user?.name.trim()[0] ?? '?').toUpperCase());
  const providerLabel = $derived(user?.provider === 'google' ? 'Google' : 'GitHub');

  async function logout() {
    busy = true;
    // Même si l'API est injoignable : on oublie la session de ce côté
    await createApi()
      .logout()
      .catch(() => undefined);
    forgetSession();
    // Rechargement complet : plus rien du compte en mémoire. Ses brouillons non envoyés
    // restent dans sa base locale et repartiront à sa prochaine connexion.
    location.assign('/login');
  }

  function onWindowClick(event: MouseEvent) {
    if (open && !root?.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onclick={onWindowClick} onkeydown={(e) => e.key === 'Escape' && (open = false)} />

{#if user}
  <div class="relative" bind:this={root}>
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={`Compte : ${user.name}`}
      title={user.name}
      onclick={() => (open = !open)}
      class="grid size-8 place-items-center overflow-hidden rounded-full border border-line bg-surface-raised text-xs font-semibold text-ink hover:border-accent/50"
    >
      {#if user.avatarUrl && !failedAvatar}
        <img
          src={user.avatarUrl}
          alt=""
          referrerpolicy="no-referrer"
          class="size-full object-cover"
          onerror={() => (failedAvatar = true)}
        />
      {:else}
        {initial}
      {/if}
    </button>
    {#if open}
      <div
        role="menu"
        aria-label="Compte"
        class="absolute right-0 z-30 mt-1 w-60 rounded-md border border-line bg-surface-raised py-1 shadow-xl"
      >
        <div class="border-b border-line px-3 pt-1.5 pb-2">
          <p class="truncate text-sm font-medium text-ink">{user.name}</p>
          <p class="truncate text-xs text-ink-faint">
            {user.email ?? 'Email non communiqué'} · {providerLabel}
          </p>
        </div>
        <a
          href={resolve('/acces-claude')}
          role="menuitem"
          onclick={() => (open = false)}
          class="mt-1 flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-hover"
        >
          <KeyRound size={14} />
          Accès Claude
        </a>
        <button
          type="button"
          role="menuitem"
          onclick={() => {
            open = false;
            onboarding.open = true;
          }}
          class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-hover"
        >
          <Sparkles size={14} />
          Les 4 étapes
        </button>
        <button
          type="button"
          role="menuitem"
          disabled={busy}
          onclick={logout}
          class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-hover disabled:opacity-50"
        >
          <LogOut size={14} />
          {busy ? 'Déconnexion…' : 'Se déconnecter'}
        </button>
      </div>
    {/if}
  </div>
{/if}
