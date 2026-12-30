type Preview = {
  title: string
  description: string
  date: string
  readTime: string
  icon: { body: string; width: number; height: number; left: number; top: number }
  colors: { bgLight: string; iconLight: string; bgDark: string; iconDark: string }
}

const SHOW_DELAY_MS = 140
const HIDE_DELAY_MS = 90
const VIEWPORT_MARGIN = 10
const CARD_GAP = 10
const SVG_NS = 'http://www.w3.org/2000/svg'

const state = {
  listeners: null as AbortController | null,
  card: null as HTMLDivElement | null,
  thumb: null as HTMLSpanElement | null,
  icon: null as SVGSVGElement | null,
  title: null as HTMLDivElement | null,
  description: null as HTMLDivElement | null,
  date: null as HTMLSpanElement | null,
  readTime: null as HTMLSpanElement | null,
  previews: null as Map<string, Preview> | null,
  loading: null as Promise<Map<string, Preview>> | null,
  activeLink: null as HTMLAnchorElement | null,
  activeKey: null as string | null,
  visible: false,
  showTimer: undefined as ReturnType<typeof setTimeout> | undefined,
  hideTimer: undefined as ReturnType<typeof setTimeout> | undefined,
  intentToken: 0,
}

function normalizePath(pathname: string): string {
  if (!pathname.endsWith('/') && !/\.[a-z0-9]+$/i.test(pathname)) return `${pathname}/`
  return pathname
}

function currentPostPath(): string {
  return normalizePath(window.location.pathname)
}

function getPreviewLink(target: EventTarget | null): HTMLAnchorElement | null {
  if (!(target instanceof Element)) return null
  const anchor = target.closest<HTMLAnchorElement>('a[href]')
  if (!anchor) return null
  if (!anchor.closest('article.prose')) return null
  if (anchor.hasAttribute('download')) return null
  const href = anchor.getAttribute('href') ?? ''
  if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
    return null
  }
  let url: URL
  try {
    url = new URL(anchor.href, window.location.href)
  } catch {
    return null
  }
  if (url.origin !== window.location.origin) return null
  if (!url.pathname.startsWith('/blog/')) return null
  if (normalizePath(url.pathname) === currentPostPath()) return null
  return anchor
}

async function loadPreviews(): Promise<Map<string, Preview>> {
  if (state.previews) return state.previews
  if (state.loading) return state.loading
  state.loading = fetch('/link-previews.json')
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json()
    })
    .then((data: { posts?: Record<string, Preview> }) => {
      const map = new Map<string, Preview>()
      for (const [key, value] of Object.entries(data.posts ?? {})) {
        map.set(normalizePath(key), value)
      }
      state.previews = map
      return map
    })
    .catch(() => {
      state.previews = new Map()
      return state.previews
    })
  return state.loading
}

function ensureCard() {
  if (state.card) return
  const card = document.createElement('div')
  card.className = 'link-preview-card'
  card.setAttribute('aria-hidden', 'true')
  const inner = document.createElement('div')
  inner.className = 'link-preview-inner'
  const top = document.createElement('div')
  top.className = 'link-preview-top'
  const thumb = document.createElement('span')
  thumb.className = 'link-preview-thumb'
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('width', '26')
  svg.setAttribute('height', '26')
  thumb.append(svg)
  const head = document.createElement('div')
  head.className = 'link-preview-head'
  const title = document.createElement('div')
  title.className = 'link-preview-title'
  const description = document.createElement('div')
  description.className = 'link-preview-description'
  head.append(title, description)
  top.append(thumb, head)

  const meta = document.createElement('div')
  meta.className = 'link-preview-meta'
  const date = document.createElement('span')
  const dot = document.createElement('span')
  dot.className = 'link-preview-dot'
  dot.setAttribute('aria-hidden', 'true')
  const readTime = document.createElement('span')
  meta.append(date, dot, readTime)

  inner.append(top, meta)
  card.append(inner)
  document.body.append(card)

  state.card = card
  state.thumb = thumb
  state.icon = svg
  state.title = title
  state.description = description
  state.date = date
  state.readTime = readTime
}

function fillCard(preview: Preview) {
  ensureCard()
  if (!state.card || !state.thumb || !state.icon) return
  if (state.title) state.title.textContent = preview.title
  if (state.description) state.description.textContent = preview.description
  if (state.date) state.date.textContent = preview.date
  if (state.readTime) state.readTime.textContent = preview.readTime

  const icon = preview.icon
  if (icon?.body) {
    state.icon.setAttribute('viewBox', `${icon.left} ${icon.top} ${icon.width} ${icon.height}`)
    state.icon.innerHTML = icon.body
  } else {
    state.icon.removeAttribute('viewBox')
    state.icon.innerHTML = ''
  }

  const colors = preview.colors
  state.thumb.style.setProperty('--lp-bg', colors.bgLight)
  state.thumb.style.setProperty('--lp-icon', colors.iconLight)
  state.thumb.style.setProperty('--lp-bg-dark', colors.bgDark)
  state.thumb.style.setProperty('--lp-icon-dark', colors.iconDark)
}

function positionCard(anchor: HTMLAnchorElement) {
  const card = state.card
  if (!card) return
  const rect = anchor.getBoundingClientRect()
  const cardWidth = card.offsetWidth || 320
  const cardHeight = card.offsetHeight || 140

  let left = rect.left
  if (left + cardWidth > window.innerWidth - VIEWPORT_MARGIN) {
    left = window.innerWidth - VIEWPORT_MARGIN - cardWidth
  }
  left = Math.max(VIEWPORT_MARGIN, left)

  let top = rect.bottom + CARD_GAP
  if (top + cardHeight > window.innerHeight - VIEWPORT_MARGIN) {
    const above = rect.top - CARD_GAP - cardHeight
    top = above >= VIEWPORT_MARGIN ? above : Math.max(VIEWPORT_MARGIN, window.innerHeight - VIEWPORT_MARGIN - cardHeight)
  }

  card.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`
}

function showCard(anchor: HTMLAnchorElement, preview: Preview) {
  fillCard(preview)
  const card = state.card
  if (!card) return
  const wasVisible = state.visible
  positionCard(anchor)
  if (!wasVisible) {
    card.classList.add('is-visible')
    state.visible = true
  }
}

function hideCard() {
  state.intentToken += 1
  if (state.showTimer !== undefined) {
    clearTimeout(state.showTimer)
    state.showTimer = undefined
  }
  if (state.hideTimer !== undefined) {
    clearTimeout(state.hideTimer)
    state.hideTimer = undefined
  }
  if (state.card && state.visible) {
    state.card.classList.remove('is-visible')
  }
  state.visible = false
  state.activeLink = null
  state.activeKey = null
}

function scheduleHide() {
  if (state.hideTimer !== undefined) clearTimeout(state.hideTimer)
  state.hideTimer = setTimeout(() => {
    state.hideTimer = undefined
    hideCard()
  }, HIDE_DELAY_MS)
}

function scheduleShow(anchor: HTMLAnchorElement, immediate = false) {
  if (state.hideTimer !== undefined) {
    clearTimeout(state.hideTimer)
    state.hideTimer = undefined
  }
  let key: string
  try {
    key = normalizePath(new URL(anchor.href, window.location.href).pathname)
  } catch {
    return
  }
  if (state.visible && state.activeLink === anchor && state.activeKey === key) return

  if (state.showTimer !== undefined) clearTimeout(state.showTimer)
  const token = ++state.intentToken

  const run = async () => {
    state.showTimer = undefined
    if (token !== state.intentToken) return
    if (!anchor.isConnected) return
    const previews = await loadPreviews()
    if (token !== state.intentToken) return
    if (!anchor.isConnected) return
    const preview = previews.get(key)
    if (!preview) return
    const rect = anchor.getBoundingClientRect()
    if (rect.bottom < 0 || rect.top > window.innerHeight) return
    state.activeLink = anchor
    state.activeKey = key
    showCard(anchor, preview)
  }

  if (immediate) {
    void run()
  } else {
    state.showTimer = setTimeout(() => void run(), SHOW_DELAY_MS)
  }
}

export function init() {
  cleanup()
  state.listeners = new AbortController()
  const { signal } = state.listeners
  const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches

  document.addEventListener(
    'pointerover',
    (event) => {
      if (event.pointerType === 'touch') return
      const link = getPreviewLink(event.target)
      if (link) {
        if (!canHover()) return
        scheduleShow(link)
      } else if (state.visible) {
        scheduleHide()
      }
    },
    { passive: true, signal },
  )

  document.addEventListener(
    'pointerout',
    (event) => {
      if (event.pointerType === 'touch') return
      const link = state.activeLink ?? getPreviewLink(event.target)
      if (!link) return
      const related = event.relatedTarget
      if (related instanceof Node && link.contains(related)) return
      if (!related) {
        scheduleHide()
        return
      }
      const nextLink = getPreviewLink(related)
      if (nextLink === link) return
      scheduleHide()
    },
    { passive: true, signal },
  )

  document.addEventListener(
    'focusin',
    (event) => {
      const link = getPreviewLink(event.target)
      if (link) scheduleShow(link, true)
    },
    { signal },
  )

  document.addEventListener(
    'focusout',
    (event) => {
      const link = state.activeLink
      if (!link) return
      const related = event.relatedTarget
      if (related instanceof Node && link.contains(related)) return
      scheduleHide()
    },
    { signal },
  )

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && state.visible) hideCard()
    },
    { signal },
  )

  window.addEventListener(
    'scroll',
    () => {
      if (state.visible || state.showTimer !== undefined) hideCard()
    },
    { passive: true, signal },
  )

  window.addEventListener(
    'resize',
    () => {
      if (state.visible) hideCard()
    },
    { passive: true, signal },
  )
}

export function cleanup() {
  state.listeners?.abort()
  state.listeners = null
  if (state.showTimer !== undefined) {
    clearTimeout(state.showTimer)
    state.showTimer = undefined
  }
  if (state.hideTimer !== undefined) {
    clearTimeout(state.hideTimer)
    state.hideTimer = undefined
  }
  state.card?.remove()
  state.card = null
  state.thumb = null
  state.icon = null
  state.title = null
  state.description = null
  state.date = null
  state.readTime = null
  state.activeLink = null
  state.activeKey = null
  state.visible = false
  state.intentToken += 1
  // Keep the fetched preview map and in-flight promise so navigations don't
  // refetch the tiny JSON file.
}
