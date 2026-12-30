import {
  STICKERS,
  formatEntryDate,
  formatStampDate,
  getEmblem,
  renderPortraitSvg,
  renderStampSvg,
  type GuestbookPayload,
  type PublicEntry,
} from '@/lib/guestbook-shared'

type Cleanup = () => void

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

function yearOf(entry: PublicEntry): string {
  const date = new Date(entry.createdAt)
  if (Number.isNaN(date.valueOf())) return 'Unknown'
  return String(date.getUTCFullYear())
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function initGuestbookYearbook(root: HTMLElement): Cleanup {
  const abort = new AbortController()
  const timers = new Set<number>()
  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector)
  const loadingEl = q<HTMLElement>('[data-gb-yb-loading]')
  const errorEl = q<HTMLElement>('[data-gb-yb-error]')
  const contentEl = q<HTMLElement>('[data-gb-yb-content]')
  const tabsEl = q<HTMLElement>('[data-gb-yb-tabs]')
  const bodyEl = q<HTMLElement>('[data-gb-yb-body]')

  let entries: PublicEntry[] = []
  let selectedYear: string | null = null

  function setError(message: string, showLink = false) {
    if (!errorEl) return
    errorEl.hidden = false
    errorEl.replaceChildren(document.createTextNode(message))
    if (showLink) {
      const link = createEl('a', 'gb-inline-link', ' Leave your stamp →')
      link.href = '/guestbook/#gb-sign'
      errorEl.append(link)
    }
  }

  function renderTabs(years: string[]) {
    if (!tabsEl) return
    tabsEl.replaceChildren()
    for (const year of years) {
      const button = createEl('button', 'gb-yb-tab', year)
      button.type = 'button'
      button.setAttribute('role', 'tab')
      button.dataset.gbYbYear = year
      const active = year === selectedYear
      button.setAttribute('aria-selected', String(active))
      button.classList.toggle('is-active', active)
      tabsEl.append(button)
    }
  }

  function computeTopEmblem(yearEntries: PublicEntry[]) {
    const counts = new Map<string, number>()
    for (const entry of yearEntries) {
      counts.set(entry.emblem, (counts.get(entry.emblem) ?? 0) + 1)
    }
    let top = ''
    let topCount = 0
    for (const [emblem, count] of counts) {
      if (count > topCount) {
        top = emblem
        topCount = count
      }
    }
    return top ? getEmblem(top).label : '—'
  }

  function reactionSummary(entry: PublicEntry): { emoji: string; count: number; label: string }[] {
    return STICKERS.filter((sticker) => (entry.reactions[sticker.id] ?? 0) > 0).map((sticker) => ({
      emoji: sticker.emoji,
      count: entry.reactions[sticker.id] ?? 0,
      label: sticker.label,
    }))
  }

  function renderYear(year: string) {
    selectedYear = year
    const yearEntries = entries
      .filter((entry) => yearOf(entry) === year)
      .sort((a, b) => new Date(a.createdAt).valueOf() - new Date(b.createdAt).valueOf())

    if (tabsEl) {
      tabsEl.querySelectorAll<HTMLButtonElement>('[data-gb-yb-year]').forEach((button) => {
        const active = button.dataset.gbYbYear === year
        button.classList.toggle('is-active', active)
        button.setAttribute('aria-selected', String(active))
      })
    }
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('year', year)
      history.replaceState(null, '', url)
    } catch {
      // ignore history failures
    }

    if (!bodyEl) return
    bodyEl.replaceChildren()

    const places = new Set(
      yearEntries.map((entry) => (entry.location ?? '').trim().toLowerCase()).filter(Boolean),
    )
    const totalReactions = yearEntries.reduce(
      (sum, entry) => sum + Object.values(entry.reactions).reduce((inner, count) => inner + count, 0),
      0,
    )

    // Cover collage
    const cover = createEl('section', 'gb-yb-cover-collage')
    cover.setAttribute('aria-label', `${year} stamp collage`)
    const stamps = yearEntries.slice(0, 14)
    stamps.forEach((entry, index) => {
      const stamp = createEl('div', 'gb-yb-collage-stamp')
      stamp.setAttribute('aria-hidden', 'true')
      stamp.style.setProperty('--yb-rot', `${((entry.seed % 17) - 8).toFixed(1)}deg`)
      stamp.style.setProperty('--yb-delay', prefersReducedMotion() ? '0ms' : `${index * 45}ms`)
      stamp.innerHTML = renderStampSvg({
        uid: `yb-${year}-${entry.id}`,
        seed: entry.seed,
        ink: entry.ink,
        emblem: entry.emblem,
        dateLabel: formatStampDate(entry.createdAt),
      })
      cover.append(stamp)
    })
    const coverTitle = createEl('div', 'gb-yb-cover-center')
    coverTitle.append(
      createEl('span', 'gb-yb-cover-kicker', 'A year in stamps'),
      createEl('span', 'gb-yb-cover-year', year),
      createEl(
        'span',
        'gb-yb-cover-caption',
        `${yearEntries.length} traveler${yearEntries.length === 1 ? '' : 's'} passed through`,
      ),
    )
    cover.append(coverTitle)
    bodyEl.append(cover)

    // Stats
    const stats = createEl('div', 'gb-yb-stats')
    const statItems: [string, string][] = [
      ['Stamps issued', String(yearEntries.length)],
      ['Home ports', String(places.size)],
      ['Visas collected', String(totalReactions)],
      ['Favorite emblem', computeTopEmblem(yearEntries)],
    ]
    for (const [label, value] of statItems) {
      const card = createEl('div', 'gb-yb-stat')
      card.append(createEl('span', 'gb-yb-stat-value', value), createEl('span', 'gb-yb-stat-label', label))
      stats.append(card)
    }
    bodyEl.append(stats)

    // Travel journal
    const journalHead = createEl('div', 'gb-yb-journal-head')
    journalHead.append(
      createEl('h2', 'gb-section-title', `${year} travel journal`),
      createEl(
        'p',
        null,
        'In chronological order — from the first stamp of the year to the last.',
      ),
    )
    bodyEl.append(journalHead)

    const journal = createEl('div', 'gb-yb-journal')
    for (const entry of yearEntries) {
      const item = createEl('article', 'gb-journal-item')
      if (entry.pinned) item.classList.add('is-pinned')
      const media = createEl('div', 'gb-journal-media')
      const portrait = createEl('div', 'gb-journal-portrait')
      portrait.setAttribute('aria-hidden', 'true')
      portrait.innerHTML = renderPortraitSvg({ name: entry.name, seed: entry.seed, ink: entry.ink })
      const stamp = createEl('div', 'gb-journal-stamp')
      stamp.setAttribute('aria-hidden', 'true')
      stamp.innerHTML = renderStampSvg({
        uid: `ybj-${year}-${entry.id}`,
        seed: entry.seed,
        ink: entry.ink,
        emblem: entry.emblem,
        dateLabel: formatStampDate(entry.createdAt),
      })
      media.append(portrait, stamp)

      const content = createEl('div', 'gb-journal-body')
      const topLine = createEl('div', 'gb-journal-top')
      const name = createEl('h3', 'gb-journal-name', entry.name)
      const date = createEl('span', 'gb-journal-date', formatEntryDate(entry.createdAt))
      topLine.append(name, date)

      const metaParts = [getEmblem(entry.emblem).label]
      if (entry.location) metaParts.push(entry.location)
      if (entry.pinned) metaParts.push('★ Hall of Fame')
      const meta = createEl('p', 'gb-journal-meta', metaParts.join(' · '))
      const message = createEl('p', 'gb-journal-message', entry.message)
      content.append(topLine, meta, message)

      if (entry.currently) {
        const currently = createEl('p', 'gb-journal-currently')
        currently.append(createEl('span', null, 'Currently: '), document.createTextNode(entry.currently))
        content.append(currently)
      }
      if (entry.reply?.text) {
        const reply = createEl('div', 'gb-journal-reply')
        reply.append(createEl('span', 'gb-reply-label', 'Note from Sadman'))
        reply.append(createEl('p', 'gb-reply-text', entry.reply.text))
        content.append(reply)
      }
      const reactions = reactionSummary(entry)
      if (reactions.length > 0) {
        const row = createEl('div', 'gb-journal-reactions')
        for (const reaction of reactions) {
          const pill = createEl('span', 'gb-journal-reaction')
          pill.title = `${reaction.label} (${reaction.count})`
          pill.append(
            createEl('span', null, reaction.emoji),
            document.createTextNode(` ${reaction.count}`),
          )
          row.append(pill)
        }
        content.append(row)
      }
      const link = createEl('a', 'gb-journal-link', 'Open passport page →')
      link.href = `/guestbook/#entry-${entry.id}`
      content.append(link)

      item.append(media, content)
      journal.append(item)
    }
    bodyEl.append(journal)
  }

  async function load() {
    if (loadingEl) loadingEl.hidden = false
    if (errorEl) errorEl.hidden = true
    try {
      const response = await fetch('/api/guestbook', {
        headers: { Accept: 'application/json' },
        signal: abort.signal,
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const payload = (await response.json()) as GuestbookPayload
      entries = Array.isArray(payload.entries) ? payload.entries : []
      if (entries.length === 0) {
        if (contentEl) contentEl.hidden = true
        setError('The yearbook is empty so far.', true)
        return
      }
      const years = [...new Set(entries.map(yearOf))]
        .filter((year) => year !== 'Unknown')
        .sort((a, b) => Number(b) - Number(a))
      if (years.length === 0) years.push('Unknown')
      let initial = new URLSearchParams(window.location.search).get('year')
      if (!initial || !years.includes(initial)) initial = years[0]
      renderTabs(years)
      if (contentEl) contentEl.hidden = false
      renderYear(initial)
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') return
      if (contentEl) contentEl.hidden = true
      setError('The yearbook could not be loaded right now. Please try again in a moment.')
    } finally {
      if (loadingEl) loadingEl.hidden = true
    }
  }

  root.addEventListener('click', (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const tab = target.closest<HTMLButtonElement>('[data-gb-yb-year]')
    if (tab?.dataset.gbYbYear) renderYear(tab.dataset.gbYbYear)
  }, { signal: abort.signal })

  void load()

  return () => {
    abort.abort()
    for (const id of timers) window.clearTimeout(id)
    timers.clear()
  }
}
