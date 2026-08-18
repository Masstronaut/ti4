<script lang="ts">
  import { onMount } from 'svelte'
  import { pwa } from '../pwa.svelte'

  onMount(() => pwa.start())
</script>

{#if pwa.offline || pwa.updateReady || pwa.installAvailable}
  <div class="pwa" role="status" aria-live="polite">
    {#if pwa.offline}
      <span class="pwa__note">Offline — showing cached reference data.</span>
    {/if}

    {#if pwa.updateReady}
      <span class="pwa__note">Update ready.</span>
      <button type="button" onclick={() => pwa.applyUpdate()}>Reload</button>
    {/if}

    {#if pwa.installAvailable}
      <span class="pwa__note">Add to your home screen for offline play.</span>
      <button type="button" onclick={() => pwa.install()}>Install</button>
      <button type="button" class="pwa__dismiss" onclick={() => pwa.dismissInstall()}>Not now</button>
    {/if}
  </div>
{/if}

<style>
  .pwa {
    align-items: center;
    background: var(--color-bg-panel);
    border: var(--border-thin);
    border-radius: var(--radius-lg);
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-4);
    padding: var(--space-3);
  }

  .pwa__note {
    color: var(--color-text-muted);
    flex: 1 1 12rem;
    font-size: var(--text-sm);
  }

  .pwa button {
    min-height: var(--tap-target);
  }

  .pwa__dismiss {
    background: transparent;
    border: var(--border-thin);
    color: var(--color-text-muted);
  }

  .pwa__dismiss:hover {
    background: var(--color-bg-muted);
  }
</style>
