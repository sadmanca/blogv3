/**
 * macOS-dock style magnification for book/poster grids
 * (GoodreadsGrid + TraktGrid + /watching/ media grid).
 *
 * On fine-pointer devices, the cover under the cursor grows to full size
 * (1.3×, lifted with a shadow) while immediate neighbours only get a subtle
 * nudge based on cursor distance (capped at ~6%, usually 1–4%). The effect is
 * purely transform-based (no layout shift), resets on pointer leave/scroll/
 * resize, and is skipped for touch devices and reduced-motion preferences.
 */

const MAX_SCALE = 1.3
const MAX_LIFT = 6
/** Maximum extra scale a neighbour can receive (at point-blank distance). */
const NEIGHBOR_GROWTH = 0.06
/** Distance (px) from a neighbour's center over which the nudge fades out. */
const NEIGHBOR_RADIUS = 150
/** Pointer within this many px of a card's horizontal edge still counts as hovering it. */
const EDGE_SLOP = 24

type DockItem = {
  card: HTMLElement
  media: HTMLElement
  centerX: number
  left: number
  right: number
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
  const itemByCard = new Map<HTMLElement, DockItem>()
  for (const card of Array.from(grid.querySelectorAll<HTMLElement>('.grid-card'))) {
    const media = card.querySelector<HTMLElement>('[data-dock-media]')
    if (!media) continue
    const item: DockItem = { card, media, centerX: 0, left: 0, right: 0, top: 0, bottom: 0 }
    items.push(item)
    itemByCard.set(card, item)
  }
  if (items.length === 0) return

  let rows: DockRow[] = []
  let pointerX = 0
  let pointerY = 0
  let targetCard: HTMLElement | null = null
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
      item.left = rect.left
      item.right = rect.right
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

  /** The "main" card is the one under the cursor (or nearest in the 8px gap). */
  const findMainItem = (row: DockRow, clientX: number): DockItem | null => {
    let containing: DockItem | null = null
    let nearest: DockItem | null = null
    let nearestEdge = Infinity
    for (const item of row.items) {
      if (clientX >= item.left && clientX <= item.right) {
        containing = item
        break
      }
      const edge = clientX < item.left ? item.left - clientX : clientX - item.right
      if (edge < nearestEdge) {
        nearestEdge = edge
        nearest = item
      }
    }
    if (containing) return containing
    return nearest && nearestEdge <= EDGE_SLOP ? nearest : null
  }

  const apply = () => {
    frame = 0
    if (!hasPointer) return
    if (rows.length === 0) measure()

    // Prefer the card actually hit-tested under the pointer (transformed covers
    // keep hit-testing over their enlarged area, which extends past the card's
    // unscaled geometry); fall back to row geometry for the gaps/padding
    // between cards where nothing inside a card is hit.
    const targetItem = targetCard ? itemByCard.get(targetCard) : null
    const targetRow = targetItem
      ? rows.find((row) => row.items.includes(targetItem)) ?? null
      : null
    const row = targetRow ?? findRow(pointerY)
    const main = targetItem ?? (row ? findMainItem(row, pointerX) : null)

    if (!row || !main) {
      if (activeCards.size > 0) resetAll()
      return
    }

    const nextActive = new Set<HTMLElement>()
    const liftFor = (scale: number) => ((scale - 1) / (MAX_SCALE - 1)) * MAX_LIFT

    for (const item of row.items) {
      if (item === main) {
        item.card.style.setProperty('--dock-scale', MAX_SCALE.toFixed(4))
        item.card.style.setProperty('--dock-lift', MAX_LIFT.toFixed(3))
        item.card.style.zIndex = String(Math.round(MAX_SCALE * 100))
        item.card.setAttribute('data-dock-active', '')
        nextActive.add(item.card)
        continue
      }

      const dx = Math.abs(pointerX - item.centerX)
      const t = Math.max(0, 1 - dx / NEIGHBOR_RADIUS)
      const eased = t * t * (3 - 2 * t)
      const scale = 1 + NEIGHBOR_GROWTH * eased
      if (scale > 1.003) {
        item.card.style.setProperty('--dock-scale', scale.toFixed(4))
        item.card.style.setProperty('--dock-lift', liftFor(scale).toFixed(3))
        item.card.style.zIndex = String(Math.round(scale * 100))
        item.card.removeAttribute('data-dock-active')
        nextActive.add(item.card)
      } else if (activeCards.has(item.card)) {
        resetCard(item.card)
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

  const cardFromTarget = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return null
    const card = target.closest<HTMLElement>('.grid-card')
    return card && grid.contains(card) ? card : null
  }

  grid.addEventListener(
    'pointerenter',
    (event) => {
      if (event.pointerType === 'touch') return
      hasPointer = true
      pointerX = event.clientX
      pointerY = event.clientY
      targetCard = cardFromTarget(document.elementFromPoint(event.clientX, event.clientY))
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
      targetCard = cardFromTarget(event.target)
      schedule()
    },
    { signal, passive: true },
  )

  const leave = () => {
    hasPointer = false
    targetCard = null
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
    targetCard = null
    resetAll()
  }
  window.addEventListener('scroll', invalidate, { signal, passive: true })
  window.addEventListener('resize', invalidate, { signal, passive: true })

  resetCallbacks.push(() => {
    hasPointer = false
    targetCard = null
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
