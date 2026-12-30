import type { PublicStory } from '@/lib/story-types'

type ViewerModule = typeof import('../stories-viewer')

const SEEN_KEY = 'sadman:stories-seen:v1'

let activeController: AbortController | null = null
let generation = 0
let viewerPromise: Promise<ViewerModule> | null = null
let viewerModule: ViewerModule | null = null

function readSeen(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === 'string')
    if (parsed && typeof parsed === 'object') return Object.keys(parsed)
    return []
  } catch {
    return []
  }
}

function writeSeen(ids: string[]) {
  try {
    const unique = [...new Set(ids)].slice(-100)
    localStorage.setItem(SEEN_KEY, JSON.stringify(unique))
  } catch {
    // storage can be unavailable (private mode/quota)
  }
}

function applySeenState(seen: string[]) {
  const seenSet = new Set(seen)
  document.querySelectorAll<HTMLElement>('[data-story-open]').forEach((el) => {
    const id = el.dataset.storyOpen
    if (!id) return
    const isSeen = seenSet.has(id)
    el.classList.toggle('is-seen', isSeen)
    el.dataset.storySeen = isSeen ? 'true' : 'false'
  })
}

function markSeen(id: string) {
  const seen = readSeen()
  if (!seen.includes(id)) {
    writeSeen([...seen, id])
    seen.push(id)
  }
  applySeenState(seen)
}

function readStoriesData(): PublicStory[] {
  const dataEl = document.getElementById('stories-data')
  if (!dataEl?.textContent) return []
  try {
    const parsed = JSON.parse(dataEl.textContent)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (story): story is PublicStory =>
        Boolean(story) &&
        typeof story.id === 'string' &&
        Array.isArray(story.slides) &&
        story.slides.length > 0,
    )
  } catch {
    return []
  }
}

function loadViewer(): Promise<ViewerModule> {
  if (!viewerPromise) {
    viewerPromise = import('../stories-viewer')
      .then((mod) => {
        viewerModule = mod
        return mod
      })
      .catch((error) => {
        viewerPromise = null
        throw error
      })
  }
  return viewerPromise
}

function isStoriesPage() {
  return location.pathname.replace(/\/+$/, '') === '/stories'
}

function syncStoriesUrl(storyId: string | null) {
  if (!isStoriesPage()) return
  try {
    const url = new URL(location.href)
    if (storyId) url.searchParams.set('s', storyId)
    else url.searchParams.delete('s')
    history.replaceState(history.state, '', url)
  } catch {
    // ignore history failures
  }
}

export function init() {
  cleanup()

  const stories = readStoriesData()
  if (stories.length === 0) return

  const storiesById = new Map(stories.map((story) => [story.id, story]))
  const controller = new AbortController()
  activeController = controller
  const { signal } = controller
  const token = ++generation

  applySeenState(readSeen())

  const warmViewer = () => {
    void loadViewer().catch(() => {})
  }

  const openStory = async (storyId: string, trigger: HTMLElement | null) => {
    if (!storiesById.has(storyId)) return
    let mod: ViewerModule
    try {
      mod = await loadViewer()
    } catch (error) {
      console.error('[stories] failed to load the story viewer', error)
      return
    }
    if (token !== generation || signal.aborted) return
    mod.openStoriesViewer(
      storyId,
      stories,
      {
        // Fires on open and whenever a swipe/arrow switches to another story.
        onOpenStory: (id) => {
          markSeen(id)
          syncStoriesUrl(id)
        },
        onCloseStory: () => syncStoriesUrl(null),
      },
      trigger,
    )
  }

  document.addEventListener(
    'pointerover',
    (event) => {
      const target = event.target
      if (target instanceof Element && target.closest('[data-story-open]')) warmViewer()
    },
    { capture: true, passive: true, signal },
  )

  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target
      if (target instanceof Element && target.closest('[data-story-open]')) warmViewer()
    },
    { capture: true, passive: true, signal },
  )

  document.addEventListener(
    'focusin',
    (event) => {
      const target = event.target
      if (target instanceof Element && target.closest('[data-story-open]')) warmViewer()
    },
    { signal },
  )

  document.addEventListener(
    'click',
    (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }
      const target = event.target
      if (!(target instanceof Element)) return
      const trigger = target.closest<HTMLElement>('[data-story-open]')
      if (!trigger) return
      const storyId = trigger.dataset.storyOpen
      if (!storyId || !storiesById.has(storyId)) return
      // Capture phase runs before Astro's ClientRouter click handler, which
      // would otherwise start a navigation to /stories/?s=... first.
      event.preventDefault()
      event.stopPropagation()
      void openStory(storyId, trigger)
    },
    { signal, capture: true },
  )

  // Deep link: /stories/?s=<story-id> opens that story automatically.
  if (isStoriesPage()) {
    const requested = new URLSearchParams(location.search).get('s')
    if (requested) {
      if (storiesById.has(requested)) {
        const trigger = document.querySelector<HTMLElement>(
          `[data-story-open="${CSS.escape(requested)}"]`,
        )
        requestAnimationFrame(() => {
          if (token !== generation || signal.aborted) return
          void openStory(requested, trigger)
        })
      } else {
        syncStoriesUrl(null)
      }
    }
  }
}

export function cleanup() {
  generation += 1
  activeController?.abort()
  activeController = null
  if (viewerModule) {
    try {
      viewerModule.destroyStoriesViewer()
    } catch {
      // ignore unmount errors during navigation
    }
  }
}
