/**
 * Client-side PWA status: offline state, install availability, and whether a
 * newer service worker is waiting. Kept unobtrusive by design — none of this
 * may block a lookup.
 */

/** Same signal as `$app/environment`'s `browser`, without the virtual import. */
const browser = typeof window !== 'undefined'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'ti4lookup:install-dismissed'

class PwaState {
  offline = $state(false)
  updateReady = $state(false)
  installAvailable = $state(false)
  installed = $state(false)

  #installPrompt: InstallPromptEvent | undefined
  #waiting: ServiceWorker | undefined
  #started = false

  start(): void {
    if (!browser || this.#started) return
    this.#started = true

    this.offline = !navigator.onLine
    addEventListener('online', () => (this.offline = false))
    addEventListener('offline', () => (this.offline = true))

    this.installed = matchMedia('(display-mode: standalone)').matches
    addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault()
      this.#installPrompt = event as InstallPromptEvent
      this.installAvailable = localStorage.getItem(DISMISS_KEY) !== 'true' && !this.installed
    })
    addEventListener('appinstalled', () => {
      this.installed = true
      this.installAvailable = false
    })

    void this.#watchServiceWorker()
  }

  async #watchServiceWorker(): Promise<void> {
    if (!('serviceWorker' in navigator)) return
    const registration = await navigator.serviceWorker.ready.catch(() => undefined)
    if (!registration) return

    const track = (worker: ServiceWorker | null): void => {
      if (!worker) return
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          this.#waiting = worker
          this.updateReady = true
        }
      })
    }

    if (registration.waiting && navigator.serviceWorker.controller) {
      this.#waiting = registration.waiting
      this.updateReady = true
    }
    registration.addEventListener('updatefound', () => track(registration.installing))
  }

  applyUpdate(): void {
    this.#waiting?.postMessage({ type: 'SKIP_WAITING' })
    this.updateReady = false
    location.reload()
  }

  async install(): Promise<void> {
    const prompt = this.#installPrompt
    if (!prompt) return
    this.installAvailable = false
    this.#installPrompt = undefined
    await prompt.prompt()
    await prompt.userChoice
  }

  dismissInstall(): void {
    this.installAvailable = false
    if (browser) localStorage.setItem(DISMISS_KEY, 'true')
  }
}

export const pwa = new PwaState()
