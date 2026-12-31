/**
 * macOS-dock style magnification for book/poster grids
 * (GoodreadsGrid + TraktGrid).
 *
 * On fine-pointer devices, moving across a row of covers scales each cover
 * based on its horizontal distance from the cursor: the hovered cover grows
 * the most and its neighbours ease down smoothly. The effect is purely
 * transform-based (no layout shift), resets on pointer leave/scroll/resize,
 * and is skipped for touch devices and reduced-motion preferences.
 */

const MAX_SCALE = 1.3
const RADIUS = 180
const MAX_LIFT = 6

type DockItem = {
  card: HTMLElement
  media: HTMLElement
  centerX: number
  top: number
  bottom: number
}

type DockRow = {
  top: number
  bottom: number
  items: DockItem[]
}

let activeController: AbortController | null = null
let resetCallbacks: Array<() => void> = []

function canUseDock() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function setupGrid(grid: HTMLElement, signal: AbortSignal) {
  const items: DockItem[] = []
  for (const card of Array.from(grid.querySelectorAll<HTMLElement>('.grid-card'))) {
    const media = card.querySelector<HTMLElement>('[data-dock-media]')
    if (!media) continue
    items.push({ card, media, centerX: 0, top: 0, bottom: 0 })
  }
  if (items.length === 0) return

  let rows: DockRow[] = []
  let pointerX = 0
  let pointerY = 0
  let frame = 0
  let hasPointer = false
  const activeCards = new Set<HTMLElement>()

  const resetCard = (card: HTMLElement) => {
    card.style.removeProperty('--dock-scale')
    card.style.removeProperty('--dock-lift')
    card.style.removeProperty('z-index')
    card.removeAttribute('data-dock-active')
  }

  const resetAll = () => {
    if (activeCards.size === 0) return
    for (const card of activeCards) resetCard(card)
    activeCards.clear()
  }

  const measure = () => {
    const groups: DockRow[] = []
    for (const item of items) {
      if (item.card.hidden || item.card.offsetParent === null) continue
      const rect = item.card.getBoundingClientRect()
      item.centerX = rect.left + rect.width / 2
      item.top = rect.top
      item.bottom = rect.bottom
      const row = groups.find((group) => Math.abs(group.top - rect.top) <= 12)
      if (row) {
        row.items.push(item)
        row.bottom = Math.max(row.bottom, rect.bottom)
      } else {
        groups.push({ top: rect.top, bottom: rect.bottom, items: [item] })
      }
    }
    for (const group of groups) {
      group.items.sort((a, b) => a.centerX - b.centerX)
    }
    rows = groups
  }

  const findRow = (clientY: number): DockRow | null => {
    let best: DockRow | null = null
    let bestDistance = Infinity
    for (const row of rows) {
      const distance =
        clientY < row.top ? row.top - clientY : clientY > row.bottom ? clientY - row.bottom : 0
      if (distance < bestDistance) {
        bestDistance = distance
        best = row
      }
    }
    return bestDistance <= 28 ? best : null
  }

  const apply = () => {
    frame = 0
    if (!hasPointer) return
    if (rows.length === 0) measure()
    const row = findRow(pointerY)
    const nextActive = new Set<HTMLElement>()

    if (row) {
      for (const item of row.items) {
        const dx = Math.abs(pointerX - item.centerX)
        const t = Math.max(0, 1 - dx / RADIUS)
        const eased = t * t * (3 - 2 * t)
        const scale = 1 + (MAX_SCALE - 1) * eased
        if (scale > 1.004) {
          const lift = ((scale - 1) / (MAX_SCALE - 1)) * MAX_LIFT
          item.card.style.setProperty('--dock-scale', scale.toFixed(4))
          item.card.style.setProperty('--dock-lift', lift.toFixed(3))
          item.card.style.zIndex = String(Math.round(scale * 100))
          item.card.setAttribute('data-dock-active', '')
          nextActive.add(item.card)
        } else if (activeCards.has(item.card)) {
          resetCard(item.card)
        }
      }
    }

    for (const card of activeCards) {
      if (!nextActive.has(card)) resetCard(card)
    }
    activeCards.clear()
    for (const card of nextActive) activeCards.add(card)
  }

  const schedule = () => {
    if (frame === 0) frame = requestAnimationFrame(apply)
  }

  grid.addEventListener(
    'pointerenter',
    (event) => {
      if (event.pointerType === 'touch') return
      hasPointer = true
      pointerX = event.clientX
      pointerY = event.clientY
      resetAll()
      rows = []
      schedule()
    },
    { signal, passive: true },
  )

  grid.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'touch') return
      hasPointer = true
      pointerX = event.clientX
      pointerY = event.clientY
      schedule()
    },
    { signal, passive: true },
  )

  const leave = () => {
    hasPointer = false
    if (frame !== 0) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    resetAll()
  }

  grid.addEventListener('pointerleave', leave, { signal, passive: true })
  grid.addEventListener('pointercancel', leave, { signal, passive: true })

  const invalidate = () => {
    rows = []
    resetAll()
  }
  window.addEventListener('scroll', invalidate, { signal, passive: true })
  window.addEventListener('resize', invalidate, { signal, passive: true })

  resetCallbacks.push(() => {
    hasPointer = false
    if (frame !== 0) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    resetAll()
    rows = []
  })
}

export function init() {
  cleanup()
  if (!canUseDock()) return

  const grids = Array.from(document.querySelectorAll<HTMLElement>('[data-dock-grid]'))
  if (grids.length === 0) return

  const controller = new AbortController()
  activeController = controller

  for (const grid of grids) {
    grid.setAttribute('data-dock-ready', 'true')
    setupGrid(grid, controller.signal)
  }
}

export function cleanup() {
  activeController?.abort()
  activeController = null
  for (const reset of resetCallbacks) reset()
  resetCallbacks = []
  document
    .querySelectorAll<HTMLElement>('[data-dock-ready]')
    .forEach((grid) => grid.removeAttribute('data-dock-ready'))
}
