import { applyMutation, type SessionMutation } from './mutations'
import { createSession, type CreateSessionInput } from './schema'
import { SessionRepository, browserStore, memoryStore, type KeyValueStore } from './storage'
import type { GameSession, SessionIndexEntry } from './types'

/**
 * Reactive wrapper over `SessionRepository`.
 *
 * Autosaves on every mutation, keeps a bounded snapshot stack for undo, and
 * surfaces save status so the UI can confirm "saved locally" without a manual
 * save workflow.
 */

const UNDO_LIMIT = 40

export type SaveStatus = 'idle' | 'saved' | 'error'

class SessionStore {
  #repository: SessionRepository
  #undoStack = $state<GameSession[]>([])

  session = $state<GameSession | undefined>(undefined)
  sessions = $state<SessionIndexEntry[]>([])
  status = $state<SaveStatus>('idle')
  lastAction = $state<string | undefined>(undefined)
  loadError = $state<string | undefined>(undefined)
  ready = $state(false)

  constructor(store: KeyValueStore) {
    this.#repository = new SessionRepository(store)
  }

  /** Idempotent; safe to call from every component that needs session data. */
  init(): void {
    if (this.ready) return
    const result = this.#repository.loadActive()
    this.session = result.session
    this.loadError = result.error
    this.sessions = this.#repository.list()
    this.ready = true
  }

  get canUndo(): boolean {
    return this.#undoStack.length > 0
  }

  #persist(session: GameSession): void {
    try {
      this.#repository.save(session)
      this.#repository.setActiveId(session.id)
      this.sessions = this.#repository.list()
      this.status = 'saved'
    } catch {
      this.status = 'error'
    }
  }

  create(input: CreateSessionInput = {}): GameSession {
    const session = createSession(input)
    this.#undoStack = []
    this.session = session
    this.#persist(session)
    return session
  }

  open(id: string): void {
    const result = this.#repository.load(id)
    if (!result.session) {
      this.loadError = result.error ?? 'Session not found'
      return
    }
    this.#undoStack = []
    this.loadError = undefined
    this.session = result.session
    this.#repository.setActiveId(id)
  }

  remove(id: string): void {
    this.#repository.delete(id)
    this.sessions = this.#repository.list()
    if (this.session?.id === id) {
      const next = this.sessions[0]
      this.session = next ? this.#repository.load(next.id).session : undefined
      this.#repository.setActiveId(this.session?.id)
      this.#undoStack = []
    }
  }

  mutate(mutation: SessionMutation): void {
    const current = this.session
    if (!current) return
    const { session, summary } = applyMutation(current, mutation)
    this.#undoStack.push(current)
    if (this.#undoStack.length > UNDO_LIMIT) this.#undoStack.shift()
    this.session = session
    this.lastAction = summary
    this.#persist(session)
  }

  undo(): void {
    const previous = this.#undoStack.pop()
    if (!previous) return
    this.session = previous
    this.lastAction = 'Undid last change'
    this.#persist(previous)
  }

  exportActive(): string | undefined {
    return this.session ? this.#repository.export(this.session.id) : undefined
  }

  import(payload: string): void {
    try {
      const session = this.#repository.import(payload)
      this.#undoStack = []
      this.session = session
      this.loadError = undefined
      this.sessions = this.#repository.list()
      this.#repository.setActiveId(session.id)
    } catch (error) {
      this.loadError = error instanceof Error ? error.message : 'Import failed'
    }
  }
}

export const sessionStore = new SessionStore(browserStore() ?? memoryStore())
export type { SessionStore }
