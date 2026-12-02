<script lang="ts">
  let { size = 22 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
  <rect width="32" height="32" rx="7" fill="var(--color-surface-raised)" />
  <path
    d="M23.5 6.5c-6.5.6-11.6 5.4-12.7 12.2l-1.3 6.8 1.6-.4 1-4.1h4.2c4.6-1.2 7.4-6.4 7.2-14.5Z"
    fill="var(--color-accent)"
  />
  <path
    d="M9.5 25.5 19 12"
    stroke="var(--color-chrome)"
    stroke-width="1.4"
    stroke-linecap="round"
  />
</svg>
