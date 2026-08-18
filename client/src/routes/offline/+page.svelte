<svelte:head>
  <title>Offline · TI4 Lookup</title>
</svelte:head>

<section class="panel offline">
  <p class="eyebrow">No connection</p>
  <h1 class="page-title">This page isn't cached yet</h1>
  <p class="muted">
    Everything you visited while online is still available. Reference data, faction views, and search all work
    from local storage.
  </p>
  <div class="offline__links">
    <a class="button" href="/search">Search</a>
    <a class="button" href="/now">Reminders</a>
    <a class="button" href="/">Home</a>
  </div>
</section>

<style>
  .offline {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-5);
  }

  .offline p {
    margin: 0;
  }

  .offline__links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
