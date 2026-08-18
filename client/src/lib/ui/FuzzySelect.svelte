<script lang="ts" generics="T">
  import { createFuzzyIndex, fuzzySearch, type FuzzyEntry } from '../fuzzy'

  /**
   * Shared catalog picker. Every catalog-backed input uses this so component
   * names never have to be spelled exactly, and so a fuzzy hit is never
   * silently accepted without an explicit confirmation.
   */
  interface Props {
    entries: Array<FuzzyEntry<T>>
    label: string
    placeholder?: string
    /** Ranking nudge for the current faction, expected type, and so on. */
    rank?: (entry: FuzzyEntry<T>) => number
    filter?: (entry: FuzzyEntry<T>) => boolean
    limit?: number
    /** Keeps focus and clears the query so several items can be added quickly. */
    multiAdd?: boolean
    emptyHint?: string
    onselect: (value: T, entry: FuzzyEntry<T>) => void
  }

  let {
    entries,
    label,
    placeholder = 'Type 2-3 letters…',
    rank,
    filter,
    limit = 8,
    multiAdd = false,
    emptyHint = 'No matching component. Check the expansion filter or try fewer letters.',
    onselect,
  }: Props = $props()

  const listId = `fuzzy-${Math.random().toString(36).slice(2, 8)}`

  let query = $state('')
  let open = $state(false)
  let activeIndex = $state(0)
  let input: HTMLInputElement | undefined = $state()

  const index = $derived(createFuzzyIndex(entries))
  const results = $derived(fuzzySearch(index, query, { limit, rank, filter }))

  $effect(() => {
    void results
    activeIndex = 0
  })

  function choose(position: number): void {
    const candidate = results[position]
    if (!candidate) return
    onselect(candidate.entry.value, candidate.entry)
    if (multiAdd) {
      query = ''
      input?.focus()
    } else {
      query = candidate.entry.label
      open = false
    }
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      open = true
      activeIndex = Math.min(activeIndex + 1, results.length - 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      activeIndex = Math.max(activeIndex - 1, 0)
    } else if (event.key === 'Enter') {
      if (!open || results.length === 0) return
      event.preventDefault()
      choose(activeIndex)
    } else if (event.key === 'Escape') {
      open = false
    }
  }
</script>

<div class="fuzzy">
  <label class="fuzzy__label" for={`${listId}-input`}>{label}</label>
  <input
    id={`${listId}-input`}
    bind:this={input}
    bind:value={query}
    type="text"
    role="combobox"
    autocomplete="off"
    autocapitalize="none"
    autocorrect="off"
    spellcheck="false"
    enterkeyhint="done"
    aria-expanded={open}
    aria-controls={listId}
    aria-autocomplete="list"
    aria-activedescendant={open && results.length ? `${listId}-option-${activeIndex}` : undefined}
    {placeholder}
    onfocus={() => (open = true)}
    onblur={() => setTimeout(() => (open = false), 120)}
    oninput={() => (open = true)}
    {onkeydown}
  />

  {#if open}
    <ul class="fuzzy__list panel" id={listId} role="listbox" aria-label={label}>
      {#each results as candidate, position (candidate.entry.id)}
        <li
          class="fuzzy__option"
          id={`${listId}-option-${position}`}
          role="option"
          aria-selected={position === activeIndex}
        >
          <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => choose(position)}>
            <span class="fuzzy__name">{candidate.entry.label}</span>
            {#if candidate.entry.secondary}
              <span class="fuzzy__meta">{candidate.entry.secondary}</span>
            {/if}
          </button>
        </li>
      {:else}
        <li class="fuzzy__empty">{emptyHint}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .fuzzy {
    display: grid;
    gap: var(--space-2);
    position: relative;
  }

  .fuzzy__label {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
  }

  .fuzzy__list {
    display: grid;
    left: 0;
    list-style: none;
    margin: 0;
    max-height: 45dvh;
    overflow-y: auto;
    padding: var(--space-1);
    position: absolute;
    right: 0;
    top: 100%;
    z-index: 5;
  }

  .fuzzy__option button {
    background: transparent;
    border: none;
    border-radius: var(--radius-md);
    color: var(--color-text);
    display: grid;
    gap: 2px;
    height: auto;
    justify-items: start;
    min-height: var(--tap-target);
    padding: var(--space-2) var(--space-3);
    text-align: left;
    width: 100%;
  }

  .fuzzy__option[aria-selected='true'] button,
  .fuzzy__option button:hover {
    background: var(--color-bg-muted);
  }

  .fuzzy__name {
    font-weight: var(--weight-semibold);
  }

  .fuzzy__meta {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .fuzzy__empty {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    padding: var(--space-3);
  }
</style>
