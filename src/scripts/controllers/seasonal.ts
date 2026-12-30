import { getActiveTheme, type SeasonalTheme } from '@/data/seasonal-themes'

const STORAGE_KEY = 'sadman:seasonal:v1'
const KONAMI_SEQUENCE = [
  'arrowup',
  'arrowup',
  'arrowdown',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'arrowleft',
  'arrowright',
  'b',
  'a',
]

let abort: AbortController | null = null
let timers: number[] = []

function isEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}

function setEnabled(enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(STORAGE_KEY, 'on')
    else localStorage.setItem(STORAGE_KEY, 'off')
  } catch {
    // ignore storage failures (private mode etc.)
  }
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function seededRandom(seed: number) {
  let state = seed || 1
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function hashSeed(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function createParticleLayer(theme: SeasonalTheme, options: { temporary?: boolean } = {}) {
  const reduced = prefersReducedMotion()
  const layer = document.createElement('div')
  layer.className = `seasonal-particles seasonal-effect-${theme.effect}${reduced ? ' is-reduced' : ''}`
  layer.setAttribute('aria-hidden', 'true')
  if (options.temporary) layer.dataset.temporary = 'true'
  const date = new Date()
  const seedStr = `${theme.id}:${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
  const random = seededRandom(hashSeed(seedStr))
  const count = reduced ? 10 : theme.effect === 'burst' ? 22 : 26
  for (let index = 0; index < count; index += 1) {
    const glyph = document.createElement('span')
    glyph.className = 'seasonal-particle'
    glyph.textContent = theme.glyphs[index % theme.glyphs.length]
    const duration =
      theme.effect === 'fall' || theme.effect === 'rise'
        ? 9 + random() * 10
        : 2.6 + random() * 3.4
    glyph.style.setProperty('--x', `${(random() * 100).toFixed(2)}%`)
    glyph.style.setProperty('--y', `${(6 + random() * 82).toFixed(1)}%`)
    glyph.style.setProperty('--size', `${(11 + random() * 14).toFixed(1)}px`)
    glyph.style.setProperty('--opacity', `${(0.32 + random() * 0.5).toFixed(2)}`)
    glyph.style.setProperty('--duration', `${duration.toFixed(2)}s`)
    glyph.style.setProperty('--delay', `${(-random() * duration).toFixed(2)}s`)
    glyph.style.setProperty('--drift', `${(-90 + random() * 180).toFixed(0)}px`)
    glyph.style.setProperty('--rot', `${(random() * 720 - 360).toFixed(0)}deg`)
    layer.append(glyph)
  }
  return layer
}

function removeSeasonalLayers() {
  document.querySelectorAll('.seasonal-particles:not([data-temporary])').forEach((node) => node.remove())
}

function updateUi(theme: SeasonalTheme | null, enabled: boolean) {
  const root = document.documentElement
  const buttons = document.querySelectorAll<HTMLElement>('[data-seasonal-toggle]')
  buttons.forEach((button) => {
    button.setAttribute('aria-pressed', String(enabled))
    const label = button.querySelector<HTMLElement>('[data-seasonal-toggle-label]')
    const text = enabled
      ? theme
        ? `${theme.emoji} ${theme.name} · seasonal on`
        : 'Seasonal on'
      : 'Seasonal effects off'
    if (label) label.textContent = text
    else if (button.dataset.seasonalToggle === 'text') button.textContent = text
    button.title = enabled
      ? 'Seasonal touches are on — click to turn off'
      : 'Turn on optional seasonal touches'
  })
  const masthead = document.querySelector<HTMLElement>('[data-seasonal-masthead]')
  if (masthead) {
    if (enabled && theme) {
      masthead.hidden = false
      masthead.textContent = `${theme.emoji} ${theme.name}`
    } else {
      masthead.hidden = true
      masthead.textContent = ''
    }
  }
  const status = document.querySelector<HTMLElement>('[data-seasonal-status]')
  if (status) {
    status.textContent = enabled && theme ? `${theme.emoji} ${theme.name}` : 'Seasonal off'
  }
  if (enabled && theme) {
    root.setAttribute('data-seasonal-theme', theme.id)
    root.style.setProperty('--seasonal-accent', theme.accent)
  } else {
    root.removeAttribute('data-seasonal-theme')
    root.style.removeProperty('--seasonal-accent')
  }
}

function applyState() {
  removeSeasonalLayers()
  const enabled = isEnabled()
  const theme = enabled ? getActiveTheme(new Date()) : null
  if (enabled && theme) {
    document.body.append(createParticleLayer(theme))
  }
  updateUi(theme, enabled)
  window.dispatchEvent(
    new CustomEvent('sadman:seasonal-change', {
      detail: { enabled, themeId: theme?.id ?? null },
    }),
  )
}

function showKonamiToast() {
  document.querySelectorAll('.konami-toast').forEach((node) => node.remove())
  const toast = document.createElement('div')
  toast.className = 'konami-toast'
  toast.setAttribute('role', 'status')
  const text = document.createElement('span')
  text.textContent = '🕹️ Konami code unlocked!'
  const link = document.createElement('a')
  link.href = '/arcade/?konami=1'
  link.textContent = 'Enter the arcade →'
  const close = document.createElement('button')
  close.type = 'button'
  close.setAttribute('aria-label', 'Dismiss Konami code message')
  close.textContent = '×'
  close.addEventListener('click', () => toast.remove())
  toast.append(text, link, close)
  document.body.append(toast)
  const timer = window.setTimeout(() => toast.remove(), 8000)
  timers.push(timer)
  // A temporary confetti pop regardless of the seasonal toggle.
  const layer = createParticleLayer(
    {
      id: 'konami',
      name: 'Konami',
      emoji: '🕹️',
      description: '',
      effect: 'burst',
      glyphs: ['✨', '🎉', '🕹️', '⭐', '💜'],
      accent: '#6854ff',
      priority: 0,
      match: () => false,
    },
    { temporary: true },
  )
  document.body.append(layer)
  const removeTimer = window.setTimeout(() => layer.remove(), 3600)
  timers.push(removeTimer)
}

function initKonami(signal: AbortSignal) {
  let index = 0
  document.addEventListener(
    'keydown',
    (event) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        index = 0
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const key = event.key.toLowerCase()
      if (key === KONAMI_SEQUENCE[index]) {
        index += 1
        if (index === KONAMI_SEQUENCE.length) {
          index = 0
          window.dispatchEvent(new CustomEvent('sadman:konami'))
          if (!window.location.pathname.startsWith('/arcade')) showKonamiToast()
        }
      } else {
        index = key === KONAMI_SEQUENCE[0] ? 1 : 0
      }
    },
    { signal },
  )
}

export function init() {
  cleanup()
  abort = new AbortController()
  const { signal } = abort

  document.addEventListener(
    'click',
    (event) => {
      const target = event.target
      if (!(target instanceof Element)) return
      const toggle = target.closest<HTMLElement>('[data-seasonal-toggle]')
      if (!toggle) return
      event.preventDefault()
      setEnabled(!isEnabled())
      applyState()
    },
    { signal },
  )

  initKonami(signal)
  applyState()
}

export function cleanup() {
  abort?.abort()
  abort = null
  for (const timer of timers) window.clearTimeout(timer)
  timers = []
  removeSeasonalLayers()
  document.querySelectorAll('.konami-toast').forEach((node) => node.remove())
  document.documentElement.removeAttribute('data-seasonal-theme')
  document.documentElement.style.removeProperty('--seasonal-accent')
}
