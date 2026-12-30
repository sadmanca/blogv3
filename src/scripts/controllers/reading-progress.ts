import { rafThrottle } from './heading-regions'

const STORAGE_KEY = 'sadman:reading-progress:v1'
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
const MAX_ENTRIES = 40
const MIN_SAVE_PROGRESS = 0.03
const COMPLETE_PROGRESS = 0.97
const MIN_RESUME_PROGRESS = 0.05
const RESUME_SCROLL_AWAY = 260
const RING_CIRCUMFERENCE = 2 * Math.PI * 10
const SAVE_DEBOUNCE_MS = 700

type ReadingEntry = {
  title: string
  url: string
  minutes: number
  progress: number
  section: string
  updatedAt: number
  dismissedAt?: number
}

type HeadingMark = {
  top: number
  text: string
}

const state = {
  listeners: null as AbortController | null,
  observer: null as ResizeObserver | null,
  saveTimer: undefined as ReturnType<typeof setTimeout> | undefined,
  resizeTimer: undefined as ReturnType<typeof setTimeout> | undefined,
  flush: null as (() => void) | null,
}

function readStore(): Record<string, ReadingEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, ReadingEntry> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue
      const entry = value as Partial<ReadingEntry>
      if (
        typeof entry.url !== 'string' ||
        typeof entry.progress !== 'number' ||
        !Number.isFinite(entry.progress) ||
        typeof entry.updatedAt !== 'number'
      ) {
        continue
      }
      out[key] = {
        title: typeof entry.title === 'string' ? entry.title : 'Untitled post',
        url: entry.url,
        minutes: typeof entry.minutes === 'number' && entry.minutes > 0 ? entry.minutes : 1,
        progress: Math.min(1, Math.max(0, entry.progress)),
        section: typeof entry.section === 'string' ? entry.section : '',
        updatedAt: entry.updatedAt,
        dismissedAt: typeof entry.dismissedAt === 'number' ? entry.dismissedAt : undefined,
      }
    }
    return out
  } catch {
    return {}
  }
}

function writeStore(store: Record<string, ReadingEntry>) {
  try {
    const entries = Object.entries(store)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, MAX_ENTRIES)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    // Ignore storage failures (private mode, quota).
  }
}

function timeLeftLabel(minutes: number, progress: number): string {
  const remaining = Math.max(1, Math.ceil(minutes * (1 - progress)))
  if (remaining >= 60) {
    const hours = Math.floor(remaining / 60)
    const mins = remaining % 60
    return mins > 0 ? `${hours} hr ${mins} min left` : `${hours} hr left`
  }
  return `${remaining} min left`
}

function isEligible(entry: ReadingEntry, now = Date.now()): boolean {
  return (
    now - entry.updatedAt < MAX_AGE_MS &&
    entry.progress >= MIN_RESUME_PROGRESS &&
    entry.progress < COMPLETE_PROGRESS
  )
}

function initContinueReading(host: HTMLElement) {
  const store = readStore()
  const now = Date.now()
  const entries = Object.values(store)
    .filter(
      (entry) =>
        isEligible(entry, now) &&
        entry.url.startsWith('/blog/') &&
        entry.dismissedAt !== entry.updatedAt,
    )
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 3)

  host.replaceChildren()
  if (entries.length === 0) {
    host.hidden = true
    return
  }

  host.hidden = false

  const head = document.createElement('div')
  head.className = 'continue-reading-head'
  const icon = document.createElement('span')
  icon.className = 'continue-reading-icon'
  icon.setAttribute('aria-hidden', 'true')
  icon.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>'
  const heading = document.createElement('h2')
  heading.textContent = 'Continue reading'
  head.append(icon, heading)
  host.append(head)

  const list = document.createElement('div')
  list.className = 'continue-reading-list'

  for (const entry of entries) {
    const pct = Math.round(entry.progress * 100)
    const card = document.createElement('a')
    card.className = 'continue-card'
    card.href = entry.url
    card.dataset.astroPrefetch = 'false'

    const top = document.createElement('div')
    top.className = 'continue-card-top'
    const title = document.createElement('span')
    title.className = 'continue-card-title'
    title.textContent = entry.title
    const badge = document.createElement('span')
    badge.className = 'continue-card-pct'
    badge.textContent = `${pct}%`
    top.append(title, badge)

    const bar = document.createElement('span')
    bar.className = 'continue-card-bar'
    bar.setAttribute('aria-hidden', 'true')
    const fill = document.createElement('span')
    fill.style.width = `${pct}%`
    bar.append(fill)

    const meta = document.createElement('span')
    meta.className = 'continue-card-meta'
    const section = entry.section ? `${entry.section} · ` : ''
    meta.textContent = `${section}${timeLeftLabel(entry.minutes, entry.progress)}`

    card.append(top, bar, meta)
    list.append(card)
  }

  host.append(list)
}

function initArticleProgress(root: HTMLElement, signal: AbortSignal) {
  const article = document.querySelector<HTMLElement>('article.prose')
  if (!article) return

  const minutes = Math.max(1, Number(root.dataset.readingMinutes) || 1)
  const postTitle = root.dataset.postTitle || document.title
  const postUrl = root.dataset.postUrl || window.location.pathname

  const hud = root.querySelector<HTMLElement>('[data-reading-hud]')
  const ring = root.querySelector<SVGCircleElement>('[data-reading-ring]')
  const percentEl = root.querySelector<HTMLElement>('[data-reading-percent]')
  const timeEl = root.querySelector<HTMLElement>('[data-reading-time]')
  const sectionEl = root.querySelector<HTMLElement>('[data-reading-section]')
  const resumeEl = root.querySelector<HTMLElement>('[data-reading-resume]')
  const resumeMeta = root.querySelector<HTMLElement>('[data-reading-resume-meta]')
  const resumeBtn = root.querySelector<HTMLButtonElement>('[data-reading-resume-btn]')
  const resumeDismiss = root.querySelector<HTMLButtonElement>('[data-reading-resume-dismiss]')
  const progressBar = document.getElementById('scroll-progress-bar')

  if (ring) {
    ring.style.strokeDasharray = String(RING_CIRCUMFERENCE)
    ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE)
  }

  let articleTop = 0
  let readStart = 0
  let readEnd = 1
  let headerOffset = 130
  let headings: HeadingMark[] = []
  let progress = 0
  let currentSection = ''
  let hudVisible = false
  let resumeVisible = false
  let resumeResolved = false
  let initialScrollY = window.scrollY
  let lastSavedProgress = -1
  let lastSavedSection = ''

  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const measure = () => {
    const chrome = document.getElementById('site-top-chrome')
    headerOffset = Math.max(84, Math.round(chrome?.getBoundingClientRect().height ?? 110))
    const rect = article.getBoundingClientRect()
    articleTop = rect.top + window.scrollY
    const articleBottom = articleTop + rect.height
    readStart = articleTop - headerOffset - 12
    readEnd = Math.max(readStart + 140, articleBottom - window.innerHeight + headerOffset)
    headings = Array.from(article.querySelectorAll<HTMLElement>('h2, h3')).map((heading) => ({
      top: heading.getBoundingClientRect().top + window.scrollY,
      text: (heading.textContent ?? '').trim(),
    }))
  }

  const computeProgress = () => {
    const span = readEnd - readStart
    if (span <= 0) return 0
    return Math.min(1, Math.max(0, (window.scrollY - readStart) / span))
  }

  const getSection = () => {
    const marker = window.scrollY + headerOffset + 64
    let current = 'Introduction'
    for (const heading of headings) {
      if (heading.top <= marker && heading.text) current = heading.text
      else if (heading.top > marker) break
    }
    return current
  }

  const persist = (force = false) => {
    const nextProgress = computeProgress()
    const nextSection = getSection()
    if (
      !force &&
      Math.abs(nextProgress - lastSavedProgress) < 0.004 &&
      nextSection === lastSavedSection
    ) {
      return
    }
    lastSavedProgress = nextProgress
    lastSavedSection = nextSection

    const store = readStore()
    if (nextProgress >= COMPLETE_PROGRESS) {
      if (store[postUrl]) {
        delete store[postUrl]
        writeStore(store)
      }
      return
    }
    if (nextProgress < MIN_SAVE_PROGRESS) return

    const existing = store[postUrl]
    store[postUrl] = {
      title: postTitle,
      url: postUrl,
      minutes,
      progress: Math.round(nextProgress * 10000) / 10000,
      section: nextSection === 'Introduction' ? '' : nextSection,
      updatedAt: Date.now(),
      // Preserve an earlier dismissal only for the same progress snapshot.
      dismissedAt:
        existing && existing.dismissedAt === existing.updatedAt ? existing.updatedAt : undefined,
    }
    writeStore(store)
  }

  const schedulePersist = () => {
    if (state.saveTimer !== undefined) clearTimeout(state.saveTimer)
    state.saveTimer = setTimeout(() => {
      state.saveTimer = undefined
      persist()
    }, SAVE_DEBOUNCE_MS)
  }

  state.flush = () => {
    if (state.saveTimer !== undefined) {
      clearTimeout(state.saveTimer)
      state.saveTimer = undefined
    }
    persist(true)
  }

  const setHudVisible = (visible: boolean) => {
    if (!hud || hudVisible === visible) return
    hudVisible = visible
    hud.hidden = !visible
    hud.classList.toggle('is-visible', visible)
  }

  const hideResume = () => {
    if (!resumeEl || !resumeVisible) return
    resumeVisible = false
    resumeEl.hidden = true
    resumeEl.classList.remove('is-visible')
  }

  const update = () => {
    progress = computeProgress()
    currentSection = getSection()
    const pct = Math.round(progress * 100)

    if (ring) ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress))
    if (percentEl) percentEl.textContent = `${pct}%`
    if (timeEl) timeEl.textContent = progress >= 0.995 ? 'Finished' : timeLeftLabel(minutes, progress)
    if (sectionEl) sectionEl.textContent = currentSection
    if (progressBar) {
      progressBar.style.transform = `translate3d(${progress * 100 - 100}%, 0, 0)`
    }

    const footer = document.querySelector('footer')
    const footerVisible = footer ? footer.getBoundingClientRect().top <= window.innerHeight - 16 : false

    if (resumeVisible) {
      if (!resumeResolved && Math.abs(window.scrollY - initialScrollY) > RESUME_SCROLL_AWAY) {
        resumeResolved = true
        hideResume()
      }
    }

    const shouldShowHud =
      !resumeVisible && window.scrollY > 140 && progress > 0.015 && !footerVisible
    setHudVisible(shouldShowHud)
  }

  const onScroll = rafThrottle(() => {
    update()
    schedulePersist()
  })

  const onResize = () => {
    if (state.resizeTimer !== undefined) clearTimeout(state.resizeTimer)
    state.resizeTimer = setTimeout(() => {
      state.resizeTimer = undefined
      measure()
      update()
    }, 120)
  }

  // Restore a saved position prompt when returning to an in-progress post.
  const store = readStore()
  const saved = store[postUrl]
  if (
    saved &&
    isEligible(saved) &&
    saved.dismissedAt !== saved.updatedAt &&
    resumeEl &&
    resumeMeta
  ) {
    resumeVisible = true
    resumeResolved = false
    resumeEl.hidden = false
    requestAnimationFrame(() => resumeEl.classList.add('is-visible'))
    const pct = Math.round(saved.progress * 100)
    const section = saved.section ? `${saved.section} · ` : ''
    resumeMeta.textContent = `${section}${pct}% read · ${timeLeftLabel(minutes, saved.progress)}`
  }

  resumeBtn?.addEventListener(
    'click',
    () => {
      if (!saved) return
      const target = readStart + (readEnd - readStart) * saved.progress
      resumeResolved = true
      hideResume()
      initialScrollY = window.scrollY
      window.scrollTo({
        top: Math.max(0, target),
        behavior: reducedMotion() ? 'auto' : 'smooth',
      })
      update()
    },
    { signal },
  )

  resumeDismiss?.addEventListener(
    'click',
    () => {
      resumeResolved = true
      const latest = readStore()
      const entry = latest[postUrl]
      if (entry) {
        entry.dismissedAt = entry.updatedAt
        writeStore(latest)
      }
      hideResume()
      update()
    },
    { signal },
  )

  measure()
  update()

  window.addEventListener('scroll', onScroll, { passive: true, signal })
  window.addEventListener('resize', onResize, { passive: true, signal })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'hidden') state.flush?.()
    },
    { signal },
  )
  window.addEventListener('pagehide', () => state.flush?.(), { signal })

  if (typeof ResizeObserver !== 'undefined') {
    state.observer = new ResizeObserver(() => {
      measure()
      update()
    })
    state.observer.observe(article)
  }
}

export function init() {
  cleanup()

  state.listeners = new AbortController()
  const { signal } = state.listeners

  const root = document.getElementById('reading-progress')
  if (root) initArticleProgress(root, signal)

  const continueHost = document.querySelector<HTMLElement>('[data-continue-reading]')
  if (continueHost) initContinueReading(continueHost)
}

export function cleanup() {
  state.listeners?.abort()
  state.listeners = null
  if (state.saveTimer !== undefined) {
    clearTimeout(state.saveTimer)
    state.saveTimer = undefined
  }
  if (state.resizeTimer !== undefined) {
    clearTimeout(state.resizeTimer)
    state.resizeTimer = undefined
  }
  state.observer?.disconnect()
  state.observer = null
  state.flush = null
}
