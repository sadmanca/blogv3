import type { PhotoItem } from '@/lib/photo-types'

type ViewerModule = typeof import('../photos-viewer')
type ViewMode = 'masonry' | 'timeline'
type LoadMode = 'infinite' | 'pages'

const VIEW_KEY = 'sadman:photos-view:v1'
const LOAD_KEY = 'sadman:photos-load:v1'
const ROW_UNIT = 4

let activeController: AbortController | null = null
let generation = 0
let viewerPromise: Promise<ViewerModule> | null = null
let viewerModule: ViewerModule | null = null
let galleryCleanup: (() => void) | null = null

function readPhotosData(): PhotoItem[] {
  const dataEl = document.getElementById('photos-data')
  if (!dataEl?.textContent) return []
  try {
    const parsed = JSON.parse(dataEl.textContent)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (photo): photo is PhotoItem =>
        Boolean(photo) &&
        typeof photo.id === 'string' &&
        typeof photo.src === 'string' &&
        typeof photo.width === 'number' &&
        typeof photo.height === 'number',
    )
  } catch {
    return []
  }
}

function loadViewer(): Promise<ViewerModule> {
  if (!viewerPromise) {
    viewerPromise = import('../photos-viewer')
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

function isPhotosPage() {
  return location.pathname.replace(/\/+$/, '') === '/photos'
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function syncPhotosUrl(photoId: string | null) {
  if (!isPhotosPage()) return
  try {
    const url = new URL(location.href)
    if (photoId) url.searchParams.set('p', photoId)
    else url.searchParams.delete('p')
    history.replaceState(history.state, '', url)
  } catch {
    // ignore history failures
  }
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage can be unavailable
  }
}

function initGallery(signal: AbortSignal): (() => void) | null {
  const gallery = document.querySelector<HTMLElement>('[data-photos-gallery]')
  if (!gallery) return null

  const items = Array.from(gallery.querySelectorAll<HTMLElement>('[data-photo-index]'))
  const groups = Array.from(gallery.querySelectorAll<HTMLElement>('[data-photo-group]'))
  const masonry = gallery.querySelector<HTMLElement>('[data-photos-masonry]')
  const sentinel = gallery.querySelector<HTMLElement>('[data-photos-sentinel]')
  const moreBtn = gallery.querySelector<HTMLButtonElement>('[data-photos-more]')
  const statusEl = gallery.querySelector<HTMLElement>('[data-photos-status]')
  const prevBtn = gallery.querySelector<HTMLButtonElement>('[data-photos-prev]')
  const nextBtn = gallery.querySelector<HTMLButtonElement>('[data-photos-next]')
  const pageButtons = Array.from(gallery.querySelectorAll<HTMLButtonElement>('[data-photos-page]'))
  const pageLabel = gallery.querySelector<HTMLElement>('[data-photos-page-label]')

  const maxIndex = items.reduce((max, el) => {
    const index = Number(el.dataset.photoIndex)
    return Number.isFinite(index) ? Math.max(max, index) : max
  }, -1)
  const total = maxIndex + 1
  if (total <= 0) return null
  const pageSize = Math.max(1, Number(gallery.dataset.pageSize) || 3)
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const params = new URLSearchParams(location.search)
  const urlView = params.get('view')
  const urlLoad = params.get('load')
  const savedView = readStored(VIEW_KEY)
  const savedLoad = readStored(LOAD_KEY)

  let view: ViewMode =
    urlView === 'masonry' || urlView === 'timeline'
      ? urlView
      : savedView === 'timeline'
        ? 'timeline'
        : 'masonry'
  let loadMode: LoadMode =
    urlLoad === 'infinite' || urlLoad === 'pages'
      ? urlLoad
      : savedLoad === 'pages'
        ? 'pages'
        : 'infinite'
  const requestedPage = Math.trunc(Number(params.get('page')))
  let page = Math.min(
    totalPages,
    Math.max(1, Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1),
  )
  let visibleCount = loadMode === 'infinite' ? Math.min(total, pageSize) : Math.min(total, page * pageSize)

  let previouslyVisible = new Set<number>()
  let firstApply = true
  let rafId = 0
  let revealTimers: number[] = []

  const syncGalleryUrl = () => {
    if (!isPhotosPage()) return
    try {
      const url = new URL(location.href)
      if (view === 'timeline') url.searchParams.set('view', 'timeline')
      else url.searchParams.delete('view')
      if (loadMode === 'pages') {
        url.searchParams.set('load', 'pages')
        if (page > 1) url.searchParams.set('page', String(page))
        else url.searchParams.delete('page')
      } else {
        url.searchParams.delete('load')
        url.searchParams.delete('page')
      }
      history.replaceState(history.state, '', url)
    } catch {
      // ignore history failures
    }
  }

  const updateControls = () => {
    gallery.dataset.photoView = view
    gallery.dataset.photoLoad = loadMode
    gallery.querySelectorAll<HTMLButtonElement>('[data-photos-view-toggle]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.photosViewToggle === view))
    })
    gallery.querySelectorAll<HTMLButtonElement>('[data-photos-load-toggle]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.photosLoadToggle === loadMode))
    })
  }

  const updatePagination = () => {
    if (prevBtn) prevBtn.disabled = page <= 1
    if (nextBtn) nextBtn.disabled = page >= totalPages
    pageButtons.forEach((button) => {
      const value = Number(button.dataset.photosPage)
      if (value === page) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
      button.hidden = value > totalPages
    })
    if (pageLabel) pageLabel.textContent = `Page ${page} of ${totalPages}`
  }

  const updateLoadUi = () => {
    if (loadMode === 'pages') {
      if (statusEl) statusEl.textContent = ''
      return
    }
    const remaining = visibleCount < total
    if (moreBtn) moreBtn.hidden = !remaining
    if (statusEl) {
      statusEl.textContent = remaining
        ? `Showing ${visibleCount} of ${total} photos`
        : `All ${total} photos loaded`
    }
  }

  const isIndexVisible = (index: number) => {
    if (loadMode === 'infinite') return index >= 0 && index < visibleCount
    const start = (page - 1) * pageSize
    return index >= start && index < start + pageSize
  }

  const applyVisibility = (reveal: boolean) => {
    const nextVisible = new Set<number>()
    for (const el of items) {
      const index = Number(el.dataset.photoIndex)
      if (!Number.isFinite(index)) continue
      const show = isIndexVisible(index)
      el.hidden = !show
      if (show) nextVisible.add(index)
    }
    for (const group of groups) {
      const anyVisible = Array.from(
        group.querySelectorAll<HTMLElement>('[data-photo-index]'),
      ).some((el) => !el.hidden)
      group.hidden = !anyVisible
    }
    if (reveal && !firstApply) {
      for (const el of items) {
        const index = Number(el.dataset.photoIndex)
        if (el.hidden || previouslyVisible.has(index)) continue
        el.classList.remove('ph-reveal')
        void el.offsetWidth
        el.classList.add('ph-reveal')
        const timer = window.setTimeout(() => {
          el.classList.remove('ph-reveal')
          revealTimers = revealTimers.filter((id) => id !== timer)
        }, 340)
        revealTimers.push(timer)
      }
    }
    previouslyVisible = nextVisible
    firstApply = false
  }

  const layoutMasonry = () => {
    if (!masonry || view !== 'masonry') return
    masonry.classList.add('is-grid')
    const computed = window.getComputedStyle(masonry)
    const gap = Number.parseFloat(computed.columnGap) || 12
    const tiles = Array.from(masonry.querySelectorAll<HTMLElement>('.ph-tile:not([hidden])'))
    if (tiles.length === 0) return
    const width = tiles[0].clientWidth
    if (!width) return
    for (const tile of tiles) {
      const naturalWidth = Number(tile.dataset.photoWidth) || 1
      const naturalHeight = Number(tile.dataset.photoHeight) || 1
      const height = width * (naturalHeight / naturalWidth)
      const span = Math.max(1, Math.ceil((height + gap) / ROW_UNIT))
      tile.style.gridRowEnd = `span ${span}`
    }
  }

  const scheduleMasonry = () => {
    if (rafId) cancelAnimationFrame(rafId)
    rafId = requestAnimationFrame(() => {
      rafId = 0
      layoutMasonry()
    })
  }

  const scrollToGalleryTop = () => {
    const top = gallery.getBoundingClientRect().top + window.scrollY - 84
    window.scrollTo({
      top: Math.max(0, top),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }

  const loadMore = () => {
    if (loadMode !== 'infinite' || visibleCount >= total) return
    visibleCount = Math.min(total, visibleCount + pageSize)
    applyVisibility(true)
    updateLoadUi()
    scheduleMasonry()
    requestAnimationFrame(maybeAutoFill)
  }

  let autoFillDepth = 0
  const maybeAutoFill = () => {
    if (loadMode !== 'infinite' || visibleCount >= total || !sentinel) return
    if (autoFillDepth > 20) return
    const rect = sentinel.getBoundingClientRect()
    if (rect.top <= window.innerHeight + 120) {
      autoFillDepth += 1
      loadMore()
    }
  }

  const setView = (nextView: ViewMode, persist: boolean) => {
    if (view === nextView) return
    view = nextView
    updateControls()
    if (nextView === 'masonry') layoutMasonry()
    scheduleMasonry()
    if (persist) {
      writeStored(VIEW_KEY, view)
      syncGalleryUrl()
    }
  }

  const setLoadMode = (nextLoad: LoadMode, persist: boolean) => {
    loadMode = nextLoad
    page = 1
    visibleCount = loadMode === 'infinite' ? Math.min(total, pageSize) : Math.min(total, pageSize)
    autoFillDepth = 0
    updateControls()
    updatePagination()
    applyVisibility(persist)
    updateLoadUi()
    scheduleMasonry()
    if (persist) {
      writeStored(LOAD_KEY, loadMode)
      syncGalleryUrl()
    }
    if (loadMode === 'infinite') requestAnimationFrame(maybeAutoFill)
  }

  const setPage = (nextPage: number, scroll: boolean) => {
    const clamped = Math.min(totalPages, Math.max(1, nextPage))
    if (loadMode !== 'pages' || clamped === page) return
    page = clamped
    applyVisibility(true)
    updatePagination()
    scheduleMasonry()
    syncGalleryUrl()
    if (scroll) scrollToGalleryTop()
  }

  // Wire controls
  gallery.querySelectorAll<HTMLButtonElement>('[data-photos-view-toggle]').forEach((button) => {
    button.addEventListener(
      'click',
      () => {
        const mode = button.dataset.photosViewToggle
        if (mode === 'masonry' || mode === 'timeline') setView(mode, true)
      },
      { signal },
    )
  })
  gallery.querySelectorAll<HTMLButtonElement>('[data-photos-load-toggle]').forEach((button) => {
    button.addEventListener(
      'click',
      () => {
        const mode = button.dataset.photosLoadToggle
        if (mode === 'infinite' || mode === 'pages') setLoadMode(mode, true)
      },
      { signal },
    )
  })
  moreBtn?.addEventListener(
    'click',
    () => {
      autoFillDepth = 0
      loadMore()
    },
    { signal },
  )
  prevBtn?.addEventListener('click', () => setPage(page - 1, true), { signal })
  nextBtn?.addEventListener('click', () => setPage(page + 1, true), { signal })
  pageButtons.forEach((button) => {
    button.addEventListener(
      'click',
      () => setPage(Number(button.dataset.photosPage), true),
      { signal },
    )
  })

  // Observers: masonry re-layout + infinite-scroll sentinel
  let resizeObserver: ResizeObserver | null = null
  if (masonry && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(scheduleMasonry)
    resizeObserver.observe(masonry)
  }
  window.addEventListener('resize', scheduleMasonry, { passive: true, signal })

  let intersectionObserver: IntersectionObserver | null = null
  if (sentinel && typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          autoFillDepth = 0
          loadMore()
        }
      },
      { rootMargin: '120px 0px' },
    )
    intersectionObserver.observe(sentinel)
  }

  // Apply initial view/visibility state.
  updateControls()
  updatePagination()
  applyVisibility(false)
  updateLoadUi()
  layoutMasonry()
  if (loadMode === 'infinite') requestAnimationFrame(maybeAutoFill)

  return () => {
    if (rafId) cancelAnimationFrame(rafId)
    resizeObserver?.disconnect()
    intersectionObserver?.disconnect()
    revealTimers.forEach((id) => clearTimeout(id))
    revealTimers = []
  }
}

export function init() {
  cleanup()

  const controller = new AbortController()
  activeController = controller
  const { signal } = controller
  const token = ++generation

  galleryCleanup = initGallery(signal)

  const photos = readPhotosData()
  if (photos.length === 0) return

  const photoIds = new Set(photos.map((photo) => photo.id))

  const warmViewer = () => {
    void loadViewer().catch(() => {})
  }

  const openPhoto = async (photoId: string, trigger: HTMLElement | null) => {
    if (!photoIds.has(photoId)) return
    let mod: ViewerModule
    try {
      mod = await loadViewer()
    } catch (error) {
      console.error('[photos] failed to load the photo viewer', error)
      return
    }
    if (token !== generation || signal.aborted) return
    mod.openPhotosViewer(
      photoId,
      photos,
      {
        onPhotoChange: (id) => syncPhotosUrl(id),
      },
      trigger,
    )
  }

  document.addEventListener(
    'pointerover',
    (event) => {
      const target = event.target
      if (target instanceof Element && target.closest('[data-photo-open]')) warmViewer()
    },
    { capture: true, passive: true, signal },
  )

  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target
      if (target instanceof Element && target.closest('[data-photo-open]')) warmViewer()
    },
    { capture: true, passive: true, signal },
  )

  document.addEventListener(
    'focusin',
    (event) => {
      const target = event.target
      if (target instanceof Element && target.closest('[data-photo-open]')) warmViewer()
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
      const trigger = target.closest<HTMLElement>('[data-photo-open]')
      if (!trigger) return
      const photoId = trigger.dataset.photoOpen
      if (!photoId || !photoIds.has(photoId)) return
      // Capture phase beats Astro's ClientRouter so the anchor doesn't navigate first.
      event.preventDefault()
      event.stopPropagation()
      void openPhoto(photoId, trigger)
    },
    { signal, capture: true },
  )

  // Deep link: /photos/?p=<photo-id> opens that photo automatically.
  if (isPhotosPage()) {
    const requested = new URLSearchParams(location.search).get('p')
    if (requested) {
      if (photoIds.has(requested)) {
        const trigger = document.querySelector<HTMLElement>(
          `[data-photo-open="${CSS.escape(requested)}"]`,
        )
        requestAnimationFrame(() => {
          if (token !== generation || signal.aborted) return
          void openPhoto(requested, trigger)
        })
      } else {
        syncPhotosUrl(null)
      }
    }
  }
}

export function cleanup() {
  generation += 1
  activeController?.abort()
  activeController = null
  galleryCleanup?.()
  galleryCleanup = null
  if (viewerModule) {
    try {
      viewerModule.destroyPhotosViewer()
    } catch {
      // ignore unmount errors during navigation
    }
  }
}
