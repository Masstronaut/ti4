import { SessionMigrationError, exportSession, importSession, migrateSession } from './schema'
import type { GameSession, SessionIndexEntry } from './types'

/**
 * Offline-first persistence. No account, no network, no server round trip.
 *
 * Each session is written under its own key so a single write is atomic. The
 * index is written afterwards; a torn write can therefore orphan a session but
 * never corrupt one. The previous known-good payload is retained so a failed
 * migration cannot destroy a working game.
 */

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
  keys(): string[]
}

export const SESSION_KEY_PREFIX = 'ti4lookup:session:'
export const SESSION_INDEX_KEY = 'ti4lookup:sessions'
export const ACTIVE_SESSION_KEY = 'ti4lookup:active-session'
const QUARANTINE_PREFIX = 'ti4lookup:quarantine:'

export function memoryStore(seed: Record<string, string> = {}): KeyValueStore {
  const map = new Map(Object.entries(seed))
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    keys: () => [...map.keys()],
  }
}

export function browserStore(): KeyValueStore | undefined {
  if (typeof localStorage === 'undefined') return undefined
  return {
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
    removeItem: (key) => localStorage.removeItem(key),
    keys: () => Object.keys(localStorage),
  }
}

export interface LoadResult {
  session?: GameSession
  /** Set when a payload existed but could not be restored. */
  error?: string
}

export class SessionRepository {
  constructor(private readonly store: KeyValueStore) {}

  private key(id: string): string {
    return `${SESSION_KEY_PREFIX}${id}`
  }

  list(): SessionIndexEntry[] {
    const raw = this.store.getItem(SESSION_INDEX_KEY)
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) return parsed as SessionIndexEntry[]
      } catch {
        // Fall through to a rebuild from session keys.
      }
    }
    return this.rebuildIndex()
  }

  /** Recovers the index by scanning session keys after a torn write. */
  private rebuildIndex(): SessionIndexEntry[] {
    const entries: SessionIndexEntry[] = []
    for (const key of this.store.keys()) {
      if (!key.startsWith(SESSION_KEY_PREFIX)) continue
      const result = this.load(key.slice(SESSION_KEY_PREFIX.length))
      if (result.session) entries.push({ id: result.session.id, name: result.session.name, updatedAt: result.session.updatedAt })
    }
    entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    this.writeIndex(entries)
    return entries
  }

  private writeIndex(entries: SessionIndexEntry[]): void {
    this.store.setItem(SESSION_INDEX_KEY, JSON.stringify(entries))
  }

  load(id: string): LoadResult {
    const raw = this.store.getItem(this.key(id))
    if (!raw) return {}
    try {
      return { session: migrateSession(JSON.parse(raw)) }
    } catch (error) {
      // Quarantine rather than delete: the user's game data is irreplaceable.
      this.store.setItem(`${QUARANTINE_PREFIX}${id}`, raw)
      const message = error instanceof SessionMigrationError ? error.message : 'Session payload could not be read'
      return { error: message }
    }
  }

  save(session: GameSession): void {
    this.store.setItem(this.key(session.id), JSON.stringify(session))
    const entries = this.list().filter((entry) => entry.id !== session.id)
    entries.unshift({ id: session.id, name: session.name, updatedAt: session.updatedAt })
    entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    this.writeIndex(entries)
  }

  delete(id: string): void {
    this.store.removeItem(this.key(id))
    this.writeIndex(this.list().filter((entry) => entry.id !== id))
    if (this.activeId() === id) this.store.removeItem(ACTIVE_SESSION_KEY)
  }

  activeId(): string | undefined {
    return this.store.getItem(ACTIVE_SESSION_KEY) ?? undefined
  }

  setActiveId(id: string | undefined): void {
    if (id) this.store.setItem(ACTIVE_SESSION_KEY, id)
    else this.store.removeItem(ACTIVE_SESSION_KEY)
  }

  /** Restores the active session, falling back to the most recent valid one. */
  loadActive(): LoadResult {
    const activeId = this.activeId()
    if (activeId) {
      const result = this.load(activeId)
      if (result.session) return result
      const fallback = this.list().find((entry) => entry.id !== activeId)
      if (!fallback) return result
      const recovered = this.load(fallback.id)
      return recovered.session ? { session: recovered.session, error: result.error } : result
    }
    const first = this.list()[0]
    return first ? this.load(first.id) : {}
  }

  export(id: string): string | undefined {
    const result = this.load(id)
    return result.session ? exportSession(result.session) : undefined
  }

  import(payload: string): GameSession {
    const session = importSession(payload)
    this.save(session)
    return session
  }
}
