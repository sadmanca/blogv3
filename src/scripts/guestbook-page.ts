import worldMapData from '@/data/world-map.json'
import {
  EMBLEMS,
  INKS,
  STICKERS,
  buildMrz,
  formatEntryDate,
  formatStampDate,
  getCountryFlag,
  getEmblem,
  getInk,
  getSticker,
  hashString,
  renderPortraitSvg,
  renderStampSvg,
  type EmblemId,
  type GuestbookPayload,
  type GuestbookStats,
  type InkId,
  type PublicEntry,
  type StickerId,
} from '@/lib/guestbook-shared'

const VOTED_KEY = 'sadman:guestbook-voted:v1'
const VIEW_KEY = 'sadman:guestbook-view:v1'
const MESSAGE_MAX = 500
const TIMING_RESET_AFTER_SIGN_MS = 0

type Cleanup = () => void

function readVoted(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(VOTED_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, string[]> = {}
    for (const [id, list] of Object.entries(parsed)) {
      if (Array.isArray(list)) out[id] = list.filter((item): item is string => typeof item === 'string')
    }
    return out
  } catch {
    return {}
  }
}

function saveVoted(voted: Record<string, string[]>) {
  try {
    localStorage.setItem(VOTED_KEY, JSON.stringify(voted))
  } catch {
    // ignore storage failures
  }
}

function readView(): 'cards' | 'list' {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards'
  } catch {
    return 'cards'
  }
}

function saveView(view: 'cards' | 'list') {
  try {
    localStorage.setItem(VIEW_KEY, view)
  } catch {
    // ignore
  }
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string | null,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function displayHost(website: string): string {
  try {
    return new URL(website).hostname.replace(/^www\./, '')
  } catch {
    return website
  }
}

export function initGuestbookPage(root: HTMLElement): Cleanup {
  const abort = new AbortController()
  const timers = new Set<number>()
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id)
      fn()
    }, ms)
    timers.add(id)
    return id
  }

  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector)
  const qa = <T extends Element>(selector: string) => Array.from(root.querySelectorAll<T>(selector))

  const form = q<HTMLFormElement>('[data-gb-form]')
  const field = (name: string) => q<HTMLInputElement | HTMLTextAreaElement>(`[data-gb-field="${name}"]`)
  const nameInput = field('name')
  const locationInput = field('location')
  const websiteInput = field('website')
  const currentlyInput = field('currently')
  const messageInput = field('message')
  const honeypot = q<HTMLInputElement>('[data-gb-honeypot]')
  const startedAtInput = q<HTMLInputElement>('[data-gb-started-at]')
  const charCount = q<HTMLElement>('[data-gb-char-count]')
  const formError = q<HTMLElement>('[data-gb-form-error]')
  const formSuccess = q<HTMLElement>('[data-gb-form-success]')
  const submitBtn = q<HTMLButtonElement>('[data-gb-submit]')
  const submitLabel = q<HTMLElement>('[data-gb-submit-label]')
  const previewStamp = q<HTMLElement>('[data-gb-preview-stamp]')
  const previewPortrait = q<HTMLElement>('[data-gb-preview-portrait]')
  const confettiHost = q<HTMLElement>('[data-gb-confetti]')
  const entriesEl = q<HTMLElement>('[data-gb-entries]')
  const hallSection = q<HTMLElement>('[data-gb-hall-section]')
  const hallEl = q<HTMLElement>('[data-gb-hall]')
  const countEl = q<HTMLElement>('[data-gb-count]')
  const loadingEl = q<HTMLElement>('[data-gb-loading]')
  const loadErrorEl = q<HTMLElement>('[data-gb-load-error]')
  const emptyEl = q<HTMLElement>('[data-gb-empty]')
  const memoryHost = q<HTMLElement>('[data-gb-memory]')
  const mapEl = q<HTMLElement>('[data-gb-map]')
  const mapLegendEl = q<HTMLElement>('[data-gb-map-legend]')
  const mapSummaryEl = q<HTMLElement>('[data-gb-map-summary]')
  const statsEls = {
    total: q<HTMLElement>('[data-gb-stat="total"]'),
    places: q<HTMLElement>('[data-gb-stat="places"]'),
    reactions: q<HTMLElement>('[data-gb-stat="reactions"]'),
  }

  if (!form || !entriesEl) return () => {}
  const formEl: HTMLFormElement = form
  const entriesContainer: HTMLElement = entriesEl

  let entries: PublicEntry[] = []
  let stats: GuestbookStats = { total: 0, places: 0, countries: 0, reactions: 0, emblems: {}, years: {} }
  let selectedEmblem: EmblemId = 'star'
  let selectedInk: InkId = 'violet'
  let voted = readVoted()
  let currentView: 'cards' | 'list' = readView()
  let submitting = false
  let loading = false
  let serverOffset = 0
  let toastTimer: number | undefined
  let toastEl: HTMLElement | null = null

  // Pick a fun random default stamp style for each visit.
  selectedEmblem = EMBLEMS[Math.floor(Math.random() * EMBLEMS.length)].id
  selectedInk = INKS[Math.floor(Math.random() * INKS.length)].id

  function resetStartTime() {
    if (startedAtInput) startedAtInput.value = String(Math.round(Date.now() + serverOffset))
  }
  resetStartTime()

  function showToast(message: string, variant: 'error' | 'info' = 'error') {
    if (!toastEl) {
      toastEl = createEl('div', 'gb-toast')
      toastEl.setAttribute('role', 'status')
      toastEl.setAttribute('aria-live', 'polite')
      root.append(toastEl)
    }
    toastEl.textContent = message
    toastEl.dataset.variant = variant
    toastEl.classList.add('is-visible')
    if (toastTimer) window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => {
      toastEl?.classList.remove('is-visible')
    }, 3200)
  }

  function syncPickers() {
    qa<HTMLButtonElement>('[data-gb-emblem]').forEach((button) => {
      const active = button.dataset.gbEmblem === selectedEmblem
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-checked', String(active))
    })
    qa<HTMLButtonElement>('[data-gb-ink]').forEach((button) => {
      const active = button.dataset.gbInk === selectedInk
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-checked', String(active))
    })
  }

  function updateCharCount() {
    if (!messageInput || !charCount) return
    charCount.textContent = `${messageInput.value.length} / ${MESSAGE_MAX}`
    charCount.classList.toggle('is-near-limit', messageInput.value.length > MESSAGE_MAX - 60)
  }

  function updatePreview() {
    const rawName = nameInput?.value.trim() ?? ''
    const previewName = rawName || 'Your Name'
    const nowIso = new Date().toISOString()
    const seed = hashString(`${previewName.toLowerCase()}|${selectedEmblem}|${selectedInk}|${nowIso.slice(0, 10)}`)
    if (previewStamp) {
      previewStamp.innerHTML = renderStampSvg({
        uid: 'preview',
        seed,
        ink: selectedInk,
        emblem: selectedEmblem,
        dateLabel: formatStampDate(nowIso),
      })
    }
    if (previewPortrait) {
      previewPortrait.innerHTML = renderPortraitSvg({
        name: previewName,
        seed,
        ink: selectedInk,
      })
    }
  }

  function setFormMessage(
    error: string | null,
    success: string | null = null,
  ) {
    if (formError) {
      formError.hidden = !error
      formError.textContent = error ?? ''
    }
    if (formSuccess) {
      formSuccess.hidden = !success
      formSuccess.textContent = success ?? ''
    }
  }

  function triggerConfetti() {
    if (!confettiHost || prefersReducedMotion()) return
    const colors = INKS.map((ink) => ink.color)
    const emojis = ['✨', '🎉', '✈️', '⭐', '💫']
    for (let i = 0; i < 18; i += 1) {
      const piece = document.createElement('span')
      piece.className = 'gb-confetti-piece'
      if (i % 3 === 0) {
        piece.textContent = emojis[i % emojis.length]
        piece.classList.add('is-emoji')
      } else {
        piece.style.background = colors[i % colors.length]
      }
      piece.style.setProperty('--cfg-x', `${(Math.random() - 0.5) * 420}px`)
      piece.style.setProperty('--cfg-rot', `${Math.round((Math.random() - 0.5) * 720)}deg`)
      piece.style.setProperty('--cfg-delay', `${Math.round(Math.random() * 160)}ms`)
      piece.style.left = `${35 + Math.random() * 30}%`
      confettiHost.append(piece)
      later(() => piece.remove(), 1800)
    }
  }

  function getPageNumbers(): Map<string, string> {
    const ascending = [...entries].sort(
      (a, b) => new Date(a.createdAt).valueOf() - new Date(b.createdAt).valueOf(),
    )
    const map = new Map<string, string>()
    ascending.forEach((entry, index) => map.set(entry.id, String(index + 1).padStart(4, '0')))
    return map
  }

  function buildReactionButton(entry: PublicEntry, stickerId: StickerId) {
    const sticker = getSticker(stickerId)
    const count = entry.reactions[stickerId] ?? 0
    const hasVoted = (voted[entry.id] ?? []).includes(stickerId)
    const label = sticker
      ? `${sticker.label} sticker${count ? ` (${count})` : ''}${hasVoted ? ' — you stuck this' : ''}`
      : stickerId
    const button = createEl('button', 'gb-react')
    button.type = 'button'
    button.dataset.gbReact = 'true'
    button.dataset.entryId = entry.id
    button.dataset.sticker = stickerId
    button.setAttribute('aria-pressed', String(hasVoted))
    button.setAttribute('aria-label', label)
    button.title = label
    button.disabled = hasVoted
    if (hasVoted) button.classList.add('is-voted')
    const emoji = createEl('span', 'gb-react-emoji', sticker?.emoji ?? '✨')
    emoji.setAttribute('aria-hidden', 'true')
    const countEl = createEl('span', 'gb-react-count', count > 0 ? String(count) : '')
    button.append(emoji, countEl)
    return button
  }

  function createEntryCard(entry: PublicEntry, pageNumber: string): HTMLElement {
    const emblem = getEmblem(entry.emblem)
    const ink = getInk(entry.ink)
    const article = createEl('article', 'gb-page')
    if (entry.pinned) article.classList.add('is-pinned')
    article.id = `entry-${entry.id}`
    article.dataset.entryId = entry.id
    article.style.setProperty('--gb-ink', ink.color)

    if (entry.pinned) {
      const flag = createEl('span', 'gb-pinned-flag', '★ Hall of Fame')
      article.append(flag)
    }

    const head = createEl('div', 'gb-page-head')
    head.append(
      createEl('span', 'gb-page-org', 'SADMAN.CA · VISITOR PASSPORT'),
      createEl('span', 'gb-page-no', `No. ${pageNumber}`),
    )
    article.append(head)

    const main = createEl('div', 'gb-page-main')
    const portrait = createEl('div', 'gb-portrait')
    portrait.setAttribute('aria-hidden', 'true')
    portrait.innerHTML = renderPortraitSvg({ name: entry.name, seed: entry.seed, ink: entry.ink })

    const fields = createEl('div', 'gb-fields')
    const nameRow = createEl('div', 'gb-name-row')
    const nameEl = createEl('h3', 'gb-name', entry.name)
    const emblemTag = createEl('span', 'gb-emblem-tag')
    emblemTag.title = `${emblem.label} stamp`
    emblemTag.textContent = emblem.label
    nameRow.append(nameEl, emblemTag)

    const list = createEl('dl', 'gb-field-list')
    const addField = (term: string, value: string | HTMLElement) => {
      const dt = createEl('dt', null, term)
      const dd = createEl('dd')
      if (typeof value === 'string') dd.textContent = value
      else dd.append(value)
      list.append(dt, dd)
    }
    addField(
      'Home port',
      [entry.location || 'Unknown', entry.country ? getCountryFlag(entry.country) : '']
        .filter(Boolean)
        .join(' '),
    )
    addField('Date of entry', formatEntryDate(entry.createdAt))
    if (entry.currently) addField('Currently', entry.currently)
    if (entry.website) {
      const link = createEl('a', 'gb-website')
      link.href = entry.website
      link.target = '_blank'
      link.rel = 'nofollow ugc noopener noreferrer'
      link.textContent = displayHost(entry.website)
      addField('Contact', link)
    }
    fields.append(nameRow, list)
    main.append(portrait, fields)
    article.append(main)

    const remarks = createEl('div', 'gb-remarks')
    remarks.append(createEl('span', 'gb-remarks-label', 'Remarks'))
    remarks.append(createEl('p', 'gb-message', entry.message))
    article.append(remarks)

    if (entry.reply?.text) {
      const reply = createEl('div', 'gb-reply')
      reply.append(createEl('span', 'gb-reply-label', 'Note from Sadman'))
      reply.append(createEl('p', 'gb-reply-text', entry.reply.text))
      article.append(reply)
    }

    const stamp = createEl('div', 'gb-stamp')
    stamp.setAttribute('aria-hidden', 'true')
    stamp.innerHTML = renderStampSvg({
      uid: entry.id,
      seed: entry.seed,
      ink: entry.ink,
      emblem: entry.emblem,
      dateLabel: formatStampDate(entry.createdAt),
    })
    article.append(stamp)

    const [mrz1, mrz2] = buildMrz(entry)
    const mrz = createEl('div', 'gb-mrz')
    mrz.setAttribute('aria-hidden', 'true')
    mrz.append(createEl('span', null, mrz1), createEl('span', null, mrz2))
    article.append(mrz)

    const foot = createEl('div', 'gb-card-foot')
    const reactions = createEl('div', 'gb-reactions')
    for (const sticker of STICKERS) reactions.append(buildReactionButton(entry, sticker.id))
    const permalink = createEl('a', 'gb-permalink', `#${pageNumber}`)
    permalink.href = `#entry-${entry.id}`
    permalink.title = `Permalink to ${entry.name}'s passport page`
    foot.append(reactions, permalink)
    article.append(foot)

    return article
  }

  function updateStats() {
    if (statsEls.total) statsEls.total.textContent = String(stats.total)
    if (statsEls.places) statsEls.places.textContent = String(stats.places)
    if (statsEls.reactions) statsEls.reactions.textContent = String(stats.reactions)
  }

  function renderMemories() {
    if (!memoryHost) return
    memoryHost.replaceChildren()
    const now = Date.now()
    const oldestFirst = [...entries].sort(
      (a, b) => new Date(a.createdAt).valueOf() - new Date(b.createdAt).valueOf(),
    )
    const eligible = oldestFirst.filter(
      (entry) => now - new Date(entry.createdAt).valueOf() >= 365 * 24 * 60 * 60 * 1000,
    )
    if (eligible.length === 0) {
      const empty = createEl('div', 'gb-memory-empty')
      const oldest = oldestFirst[0]
      if (oldest) {
        const ageDays = Math.max(
          0,
          Math.floor((now - new Date(oldest.createdAt).valueOf()) / (24 * 60 * 60 * 1000)),
        )
        empty.append(
          createEl('strong', null, 'No year-old stamps yet.'),
          createEl(
            'span',
            null,
            ageDays > 0
              ? ` The oldest stamp is ${ageDays} day${ageDays === 1 ? '' : 's'} young — come back next year for a throwback.`
              : ' The guestbook is just getting started — sign today and visit next year.',
          ),
        )
      } else {
        empty.textContent = 'No stamps yet — sign today and visit next year for a throwback.'
      }
      memoryHost.append(empty)
      return
    }
    const daySeed = new Date().toISOString().slice(0, 10)
    const seed = hashString(`${daySeed}:${eligible.map((entry) => entry.id).join(',')}`)
    const pick = eligible[seed % eligible.length]
    const pageNumbers = getPageNumbers()
    const card = createEl('article', 'gb-memory-card')
    const stamp = createEl('div', 'gb-memory-stamp')
    stamp.setAttribute('aria-hidden', 'true')
    stamp.innerHTML = renderStampSvg({
      uid: `memory-${pick.id}`,
      seed: pick.seed,
      ink: pick.ink,
      emblem: pick.emblem,
      dateLabel: formatStampDate(pick.createdAt),
    })
    const body = createEl('div', 'gb-memory-body')
    const where = [pick.location, pick.country ? getCountryFlag(pick.country) : '']
      .filter(Boolean)
      .join(' ')
    const meta = createEl(
      'div',
      'gb-memory-meta',
      `${formatEntryDate(pick.createdAt)}${where ? ` · ${where}` : ''}`,
    )
    const quote = createEl('blockquote', 'gb-memory-message')
    const excerpt =
      pick.message.length > 220 ? `${pick.message.slice(0, 219).trimEnd()}…` : pick.message
    quote.textContent = `“${excerpt}”`
    const foot = createEl('div', 'gb-memory-footer')
    foot.append(
      createEl('span', 'gb-memory-name', `— ${pick.name}`),
      (() => {
        const link = createEl('a', 'gb-memory-link', `Visit stamp No. ${pageNumbers.get(pick.id) ?? '0001'} →`)
        link.href = `#entry-${pick.id}`
        return link
      })(),
    )
    body.append(createEl('div', 'gb-memory-kicker', 'From the archive'), meta, quote, foot)
    card.append(stamp, body)
    memoryHost.append(card)
  }

  function renderMap() {
    if (!mapEl) return
    const counts = new Map<string, number>()
    for (const entry of entries) {
      const code = typeof entry.country === 'string' ? entry.country.toUpperCase() : ''
      if (code && worldMapData.countries[code as keyof typeof worldMapData.countries]) {
        counts.set(code, (counts.get(code) ?? 0) + 1)
      }
    }
    const countryCount = counts.size
    if (mapSummaryEl) {
      mapSummaryEl.textContent =
        countryCount > 0
          ? `Stamps from ${countryCount} ${countryCount === 1 ? 'country' : 'countries'}`
          : 'Stamps from 0 countries — be the first to light up the map'
    }
    mapEl.setAttribute('aria-label',
      countryCount > 0
        ? `Dotted world map showing guestbook stamps from ${countryCount} countries`
        : 'Dotted world map of guestbook stamps; no countries stamped yet',
    )
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('viewBox', `0 0 ${worldMapData.width} ${worldMapData.height}`)
    svg.setAttribute('class', 'gb-map-svg')
    svg.setAttribute('aria-hidden', 'true')
    const dots = document.createElementNS(ns, 'path')
    dots.setAttribute('d', worldMapData.dots.map(([x, y]) => `M${x} ${y}h.01`).join(''))
    dots.setAttribute('class', 'gb-map-dots')
    dots.setAttribute('stroke-width', '0.62')
    dots.setAttribute('stroke-linecap', 'round')
    dots.setAttribute('fill', 'none')
    svg.append(dots)
    for (const [code, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
      const coords = worldMapData.countries[code as keyof typeof worldMapData.countries]
      if (!coords) continue
      const [x, y] = coords
      const pin = document.createElementNS(ns, 'g')
      pin.setAttribute('class', 'gb-map-pin')
      const halo = document.createElementNS(ns, 'circle')
      halo.setAttribute('cx', String(x))
      halo.setAttribute('cy', String(y))
      halo.setAttribute('r', String(1.7 + Math.min(2.6, Math.sqrt(count) * 0.75)))
      halo.setAttribute('class', 'gb-map-pin-halo')
      const dot = document.createElementNS(ns, 'circle')
      dot.setAttribute('cx', String(x))
      dot.setAttribute('cy', String(y))
      dot.setAttribute('r', String(0.95 + Math.min(1.6, Math.sqrt(count) * 0.4)))
      dot.setAttribute('class', 'gb-map-pin-dot')
      const title = document.createElementNS(ns, 'title')
      const name = worldMapData.names[code as keyof typeof worldMapData.names] ?? code
      title.textContent = `${name}: ${count} ${count === 1 ? 'stamp' : 'stamps'}`
      pin.append(halo, dot, title)
      svg.append(pin)
    }
    mapEl.replaceChildren(svg)
    if (!mapLegendEl) return
    mapLegendEl.replaceChildren()
    if (counts.size === 0) {
      const empty = createEl(
        'p',
        'gb-map-empty',
        'No passport countries yet — new stamps add a coarse country from Cloudflare edge headers (no IP stored).',
      )
      mapLegendEl.append(empty)
      return
    }
    for (const [code, count] of [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
      const name = worldMapData.names[code as keyof typeof worldMapData.names] ?? code
      const chip = createEl('span', 'gb-map-chip')
      chip.append(
        createEl('span', 'gb-map-chip-flag', getCountryFlag(code)),
        createEl('span', 'gb-map-chip-name', name),
        createEl('span', 'gb-map-chip-count', String(count)),
      )
      mapLegendEl.append(chip)
    }
  }

  function renderAll() {
    updateStats()
    renderMemories()
    renderMap()
    const pageNumbers = getPageNumbers()
    const pinned = entries.filter((entry) => entry.pinned)
    const regular = entries.filter((entry) => !entry.pinned)

    if (hallEl && hallSection) {
      hallEl.replaceChildren()
      if (pinned.length > 0) {
        hallSection.hidden = false
        pinned.forEach((entry, index) => {
          const card = createEntryCard(entry, pageNumbers.get(entry.id) ?? '0001')
          card.style.animationDelay = prefersReducedMotion() ? '' : `${Math.min(index, 6) * 45}ms`
          hallEl.append(card)
        })
      } else {
        hallSection.hidden = true
      }
    }

    entriesContainer.replaceChildren()
    regular.forEach((entry, index) => {
      const card = createEntryCard(entry, pageNumbers.get(entry.id) ?? '0001')
      card.style.animationDelay = prefersReducedMotion() ? '' : `${Math.min(index, 8) * 35}ms`
      entriesContainer.append(card)
    })

    if (countEl) countEl.textContent = String(entries.length)
    if (emptyEl) {
      if (entries.length === 0) {
        emptyEl.hidden = false
        const text = emptyEl.querySelector('p')
        if (text) text.textContent = 'No stamps yet — be the first traveler to sign the guestbook.'
      } else if (regular.length === 0) {
        emptyEl.hidden = false
        const text = emptyEl.querySelector('p')
        if (text) text.textContent = 'Featured stamps live in the Hall of Fame above — add the next one!'
      } else {
        emptyEl.hidden = true
      }
    }
  }

  function applyView() {
    entriesContainer.classList.toggle('is-list', currentView === 'list')
    qa<HTMLButtonElement>('[data-gb-view]').forEach((button) => {
      const active = button.dataset.gbView === currentView
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', String(active))
    })
  }

  async function loadEntries() {
    if (loading) return
    loading = true
    if (loadingEl) loadingEl.hidden = false
    if (loadErrorEl) loadErrorEl.hidden = true
    try {
      const response = await fetch('/api/guestbook', {
        headers: { Accept: 'application/json' },
        signal: abort.signal,
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const payload = (await response.json()) as GuestbookPayload
      entries = Array.isArray(payload.entries) ? payload.entries : []
      if (payload.stats) stats = payload.stats
      if (typeof payload.serverTime === 'number' && Number.isFinite(payload.serverTime)) {
        serverOffset = payload.serverTime - Date.now()
        resetStartTime()
      }
      renderAll()
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') return
      if (loadErrorEl) {
        loadErrorEl.hidden = false
        loadErrorEl.replaceChildren(
          document.createTextNode('Passport control could not load the stamps. '),
          (() => {
            const retry = createEl('button', 'gb-inline-btn', 'Try again')
            retry.type = 'button'
            retry.dataset.gbRetry = 'true'
            return retry
          })(),
        )
      }
    } finally {
      loading = false
      if (loadingEl) loadingEl.hidden = true
    }
  }

  function refreshEntryReactions(entryId: string) {
    const entry = entries.find((item) => item.id === entryId)
    if (!entry) return
    const entryVoted = voted[entryId] ?? []
    root.querySelectorAll<HTMLButtonElement>(`[data-gb-react][data-entry-id="${entryId}"]`).forEach((button) => {
      const stickerId = button.dataset.sticker ?? ''
      const sticker = getSticker(stickerId)
      const count = entry.reactions[stickerId] ?? 0
      const hasVoted = entryVoted.includes(stickerId)
      const countSpan = button.querySelector<HTMLElement>('.gb-react-count')
      if (countSpan) countSpan.textContent = count > 0 ? String(count) : ''
      const label = sticker
        ? `${sticker.label} sticker${count ? ` (${count})` : ''}${hasVoted ? ' — you stuck this' : ''}`
        : stickerId
      button.setAttribute('aria-pressed', String(hasVoted))
      button.setAttribute('aria-label', label)
      button.title = label
      button.classList.toggle('is-voted', hasVoted)
      button.disabled = hasVoted
    })
  }

  async function handleReaction(button: HTMLButtonElement) {
    const entryId = button.dataset.entryId ?? ''
    const stickerId = button.dataset.sticker ?? ''
    const entry = entries.find((item) => item.id === entryId)
    if (!entry) return
    const entryVoted = voted[entryId] ?? []
    if (entryVoted.includes(stickerId)) {
      refreshEntryReactions(entryId)
      return
    }
    button.disabled = true
    button.classList.add('is-pending')
    try {
      const response = await fetch('/api/guestbook-react', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: entryId, sticker: stickerId }),
        signal: abort.signal,
      })
      const payload = (await response.json().catch(() => ({}))) as {
        reactions?: Record<string, number>
        error?: string
      }
      if (!response.ok) throw new Error(payload.error || 'Could not add that sticker.')
      if (payload.reactions) entry.reactions = payload.reactions
      voted[entryId] = [...entryVoted, stickerId]
      saveVoted(voted)
      stats.reactions += 1
      updateStats()
      refreshEntryReactions(entryId)
      const updatedBtn = root.querySelector<HTMLButtonElement>(
        `[data-gb-react][data-entry-id="${entryId}"][data-sticker="${stickerId}"]`,
      )
      if (updatedBtn && !prefersReducedMotion()) {
        updatedBtn.classList.add('is-popping')
        later(() => updatedBtn.classList.remove('is-popping'), 420)
      }
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') return
      button.disabled = false
      showToast(error instanceof Error ? error.message : 'Could not add that sticker.')
    } finally {
      button.classList.remove('is-pending')
    }
  }

  function highlightEntry(entry: PublicEntry) {
    const node = document.getElementById(`entry-${entry.id}`)
    if (!node) return
    const reduced = prefersReducedMotion()
    node.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' })
    node.classList.add('is-highlight')
    later(() => node.classList.remove('is-highlight'), 2300)
  }

  function pickRandomEntry() {
    if (entries.length === 0) {
      showToast('No stamps to explore yet — be the first!', 'info')
      return
    }
    const pool = entries
    const pick = pool[Math.floor(Math.random() * pool.length)]
    highlightEntry(pick)
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault()
    if (submitting) return
    setFormMessage(null)

    const name = nameInput?.value.trim() ?? ''
    const message = messageInput?.value.trim() ?? ''
    if (name.length < 2) {
      setFormMessage('Please enter a name (2–40 characters).')
      nameInput?.focus()
      return
    }
    if (message.length < 3) {
      setFormMessage('Please leave a short message (3–500 characters).')
      messageInput?.focus()
      return
    }
    if (honeypot?.value.trim()) {
      setFormMessage('Something went wrong. Please refresh and try again.')
      return
    }

    submitting = true
    if (submitBtn) submitBtn.disabled = true
    if (submitLabel) submitLabel.textContent = 'Stamping your passport…'
    formEl.classList.add('is-submitting')

    try {
      const response = await fetch('/api/guestbook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          location: locationInput?.value ?? '',
          website: websiteInput?.value ?? '',
          currently: currentlyInput?.value ?? '',
          message,
          emblem: selectedEmblem,
          ink: selectedInk,
          company: honeypot?.value ?? '',
          startedAt: Number(startedAtInput?.value || 0),
        }),
        signal: abort.signal,
      })
      const payload = (await response.json().catch(() => ({}))) as {
        entry?: PublicEntry
        stats?: GuestbookStats
        error?: string
      }
      if (!response.ok || !payload.entry) {
        throw new Error(payload.error || 'Could not stamp your passport right now.')
      }
      const newEntry = payload.entry
      entries = [newEntry, ...entries.filter((item) => item.id !== newEntry.id)]
      if (payload.stats) stats = payload.stats
      else stats.total += 1
      renderAll()
      applyView()

      formEl.reset()
      resetStartTime()
      updateCharCount()
      // Fresh random stamp style for the next visitor.
      selectedEmblem = EMBLEMS[Math.floor(Math.random() * EMBLEMS.length)].id
      selectedInk = INKS[Math.floor(Math.random() * INKS.length)].id
      syncPickers()
      updatePreview()

      const pageNo = getPageNumbers().get(newEntry.id) ?? ''
      setFormMessage(null, `Welcome to sadman.ca, ${newEntry.name}! Passport No. ${pageNo} has been issued.`)
      triggerConfetti()
      const node = document.getElementById(`entry-${newEntry.id}`)
      if (node) {
        const reduced = prefersReducedMotion()
        later(() => {
          node.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' })
          node.classList.add('is-new')
          later(() => node.classList.remove('is-new'), 4200)
        }, 80)
      }
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') return
      setFormMessage(error instanceof Error ? error.message : 'Could not stamp your passport right now.')
    } finally {
      submitting = false
      if (submitBtn) submitBtn.disabled = false
      if (submitLabel) submitLabel.textContent = 'Stamp my passport'
      formEl.classList.remove('is-submitting')
      if (TIMING_RESET_AFTER_SIGN_MS) resetStartTime()
    }
  }

  // Event wiring (root-scoped; DOM is replaced on navigation).
  formEl.addEventListener('submit', (event) => {
    void handleSubmit(event as SubmitEvent)
  }, { signal: abort.signal })

  formEl.addEventListener('input', (event) => {
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (target === messageInput) updateCharCount()
    if (target === nameInput) updatePreview()
  }, { signal: abort.signal })

  root.addEventListener('click', (event) => {
    const target = event.target
    if (!(target instanceof Element)) return

    const emblemBtn = target.closest<HTMLButtonElement>('[data-gb-emblem]')
    if (emblemBtn) {
      const id = emblemBtn.dataset.gbEmblem as EmblemId
      if (EMBLEMS.some((emblem) => emblem.id === id)) {
        selectedEmblem = id
        syncPickers()
        updatePreview()
      }
      return
    }

    const inkBtn = target.closest<HTMLButtonElement>('[data-gb-ink]')
    if (inkBtn) {
      const id = inkBtn.dataset.gbInk as InkId
      if (INKS.some((ink) => ink.id === id)) {
        selectedInk = id
        syncPickers()
        updatePreview()
      }
      return
    }

    const viewBtn = target.closest<HTMLButtonElement>('[data-gb-view]')
    if (viewBtn) {
      currentView = viewBtn.dataset.gbView === 'list' ? 'list' : 'cards'
      saveView(currentView)
      applyView()
      return
    }

    if (target.closest('[data-gb-random]')) {
      pickRandomEntry()
      return
    }

    if (target.closest('[data-gb-retry]')) {
      void loadEntries()
      return
    }

    const reactBtn = target.closest<HTMLButtonElement>('[data-gb-react]')
    if (reactBtn) {
      void handleReaction(reactBtn)
    }
  }, { signal: abort.signal })

  syncPickers()
  updateCharCount()
  updatePreview()
  applyView()
  void loadEntries()

  return () => {
    abort.abort()
    for (const id of timers) window.clearTimeout(id)
    timers.clear()
    if (toastTimer) window.clearTimeout(toastTimer)
    toastEl?.remove()
  }
}
