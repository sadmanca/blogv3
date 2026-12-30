import {
  EMBLEM_IDS,
  EMBLEMS,
  INK_IDS,
  STICKER_IDS,
  STICKERS,
  escapeXml,
  getEmblem,
  getInk,
  getSticker,
  type EmblemId,
  type GuestbookEntry,
  type GuestbookPayload,
  type GuestbookStats,
  type InkId,
  type PublicEntry,
  type StickerId,
} from './guestbook-shared'

export const ENTRY_KEY_PREFIX = 'guestbook:v1:entry:'
export const SITE_HOME = 'https://sadman.ca'
export const GUESTBOOK_PATH = '/guestbook/'

export interface KvListResult {
  keys: { name: string }[]
  list_complete: boolean
  cursor?: string
}

export interface GuestbookKv {
  get(key: string, type?: string): Promise<unknown>
  put(key: string, value: string): Promise<void>
  list(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<KvListResult>
}

export interface GuestbookEnv {
  GUESTBOOK_KV?: GuestbookKv
  RATE_LIMITER?: { limit: (options: { key: string }) => Promise<{ success: boolean }> }
}

const MAX_ENTRIES = 2_000
const MAX_LINKS_IN_MESSAGE = 1
const SPAM_PATTERN =
  /\b(?:viagra|cialis|casino|porn|xxx|crypto\s*airdrop|buy\s+followers|free\s+followers|loan\s+offer|replica\s+watch)\b/i

function isEntry(value: unknown): value is GuestbookEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.id === 'string' &&
    typeof entry.createdAt === 'string' &&
    typeof entry.name === 'string' &&
    typeof entry.message === 'string'
  )
}

function normalizeCountry(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const code = value.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX' || code === 'T1') return null
  return code
}

function normalizeEntry(raw: GuestbookEntry): GuestbookEntry {
  return {
    id: raw.id,
    createdAt: raw.createdAt,
    name: raw.name,
    website: typeof raw.website === 'string' && raw.website ? raw.website : null,
    location: typeof raw.location === 'string' && raw.location ? raw.location : null,
    country: normalizeCountry(raw.country),
    currently: typeof raw.currently === 'string' && raw.currently ? raw.currently : null,
    message: raw.message,
    emblem: (EMBLEM_IDS.has(raw.emblem) ? raw.emblem : 'star') as EmblemId,
    ink: (INK_IDS.has(raw.ink) ? raw.ink : 'violet') as InkId,
    seed: Number.isFinite(raw.seed) ? raw.seed : 1,
    pinned: raw.pinned === true,
    status: raw.status === 'hidden' ? 'hidden' : 'published',
    reactions:
      raw.reactions && typeof raw.reactions === 'object'
        ? Object.fromEntries(
            Object.entries(raw.reactions)
              .filter(([key, count]) => STICKER_IDS.has(key) && Number.isFinite(Number(count)))
              .map(([key, count]) => [key, Math.max(0, Math.min(9999, Math.trunc(Number(count))))]),
          )
        : {},
    reply:
      raw.reply && typeof raw.reply.text === 'string' && raw.reply.text.trim()
        ? { text: raw.reply.text, updatedAt: String(raw.reply.updatedAt || new Date().toISOString()) }
        : null,
  }
}

export async function listAllEntries(kv: GuestbookKv) {
  const keys: string[] = []
  let cursor: string | undefined
  for (let page = 0; page < 20; page += 1) {
    const listed = await kv.list({ prefix: ENTRY_KEY_PREFIX, cursor, limit: 1000 })
    for (const key of listed.keys ?? []) {
      if (key.name.startsWith(ENTRY_KEY_PREFIX)) keys.push(key.name)
    }
    if (listed.list_complete || !listed.cursor) break
    cursor = listed.cursor
  }

  const values = await Promise.all(
    keys.slice(0, MAX_ENTRIES).map(async (key) => {
      try {
        const value = await kv.get(key, 'json')
        return isEntry(value) ? normalizeEntry(value) : null
      } catch {
        return null
      }
    }),
  )

  return values
    .filter((entry): entry is GuestbookEntry => Boolean(entry))
    .sort((a, b) => {
      const diff = new Date(b.createdAt).valueOf() - new Date(a.createdAt).valueOf()
      return diff !== 0 ? diff : b.id.localeCompare(a.id)
    })
}

export function toPublicEntry(entry: GuestbookEntry): PublicEntry {
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    name: entry.name,
    website: entry.website,
    location: entry.location,
    country: entry.country ?? null,
    currently: entry.currently,
    message: entry.message,
    emblem: entry.emblem,
    ink: entry.ink,
    seed: entry.seed,
    pinned: entry.pinned,
    reactions: { ...entry.reactions },
    reply: entry.reply ? { ...entry.reply } : null,
  }
}

export function computeGuestbookStats(entries: GuestbookEntry[]): GuestbookStats {
  const places = new Set<string>()
  const countries = new Set<string>()
  const emblems: Record<string, number> = {}
  const years: Record<string, number> = {}
  let reactions = 0
  for (const entry of entries) {
    if (entry.status === 'hidden') continue
    if (entry.location) places.add(entry.location.trim().toLowerCase())
    const country = normalizeCountry(entry.country)
    if (country) countries.add(country)
    emblems[entry.emblem] = (emblems[entry.emblem] ?? 0) + 1
    const year = String(new Date(entry.createdAt).getUTCFullYear() || '')
    if (year) years[year] = (years[year] ?? 0) + 1
    for (const count of Object.values(entry.reactions)) reactions += count
  }
  return {
    total: entries.filter((entry) => entry.status !== 'hidden').length,
    places: places.size,
    countries: countries.size,
    reactions,
    emblems,
    years,
  }
}

export async function getPublicPayload(kv: GuestbookKv): Promise<GuestbookPayload> {
  const all = await listAllEntries(kv)
  const published = all.filter((entry) => entry.status !== 'hidden')
  return {
    entries: published.map(toPublicEntry),
    stats: computeGuestbookStats(published),
    serverTime: Date.now(),
  }
}

export function cleanSingleLine(value: unknown, maxLength: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

export function cleanMultiline(value: unknown, maxLength: number): string {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLength)
}

function cleanWebsite(value: unknown): string | null | 'invalid' {
  const raw = cleanSingleLine(value, 220)
  if (!raw) return null
  let candidate = raw
  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) candidate = `https://${candidate}`
  try {
    const url = new URL(candidate)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'invalid'
    if (!url.hostname || (!url.hostname.includes('.') && url.hostname !== 'localhost')) {
      return 'invalid'
    }
    if (url.href.length > 220) return 'invalid'
    return url.href
  } catch {
    return 'invalid'
  }
}

export interface NewGuestbookInput {
  name: string
  website: string | null
  location: string | null
  country?: string | null
  currently: string | null
  message: string
  emblem: EmblemId
  ink: InkId
}

export type ValidationResult =
  | { ok: true; value: NewGuestbookInput }
  | { ok: false; error: string }

export function validateGuestbookSubmission(raw: unknown, now = Date.now()): ValidationResult {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Invalid request.' }
  const body = raw as Record<string, unknown>

  // Honeypot: real visitors never see or fill this field.
  if (typeof body.company === 'string' && body.company.trim().length > 0) {
    return { ok: false, error: 'Something went wrong. Please try again.' }
  }

  const startedAt = Number(body.startedAt)
  if (!Number.isFinite(startedAt)) {
    return { ok: false, error: 'Please refresh the page and try again.' }
  }
  const elapsed = now - startedAt
  // The client syncs its clock with serverTime, but still tolerate a device
  // clock running ahead of the Worker (negative elapsed) rather than rejecting
  // real visitors; only clearly instant posts are blocked.
  if (elapsed >= 0 && elapsed < 1200) {
    return { ok: false, error: 'That was fast! Take a breath, then stamp your passport again.' }
  }
  if (elapsed > 24 * 60 * 60 * 1000) {
    return { ok: false, error: 'This form expired. Refresh the page and try again.' }
  }

  const name = cleanSingleLine(body.name, 40)
  if (name.length < 2) return { ok: false, error: 'Please enter a name (2–40 characters).' }
  if (/^[\d\s._-]+$/.test(name)) {
    return { ok: false, error: 'Please enter a real name or handle.' }
  }

  const message = cleanMultiline(body.message, 500)
  if (message.length < 3) {
    return { ok: false, error: 'Please leave a short message (3–500 characters).' }
  }
  const linkMatches = message.match(/https?:\/\//gi)?.length ?? 0
  if (linkMatches > MAX_LINKS_IN_MESSAGE) {
    return { ok: false, error: 'Please keep links in the website field instead of the message.' }
  }
  if (SPAM_PATTERN.test(`${name} ${message}`)) {
    return { ok: false, error: 'That message was flagged by passport control. Please keep it friendly.' }
  }

  const website = cleanWebsite(body.website)
  if (website === 'invalid') {
    return { ok: false, error: 'That website URL doesn’t look right. Try https://example.com.' }
  }

  const location = cleanSingleLine(body.location, 50) || null
  const currently = cleanSingleLine(body.currently, 100) || null
  const emblem = EMBLEM_IDS.has(String(body.emblem))
    ? (String(body.emblem) as EmblemId)
    : 'star'
  const ink = INK_IDS.has(String(body.ink)) ? (String(body.ink) as InkId) : 'violet'

  return {
    ok: true,
    value: { name, website, location, currently, message, emblem, ink },
  }
}

function randomBase36(length: number): string {
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz'
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let out = ''
  for (const byte of bytes) out += alphabet[byte % alphabet.length]
  return out
}

function randomSeed(): number {
  const values = new Uint32Array(1)
  crypto.getRandomValues(values)
  return values[0] || 1
}

export async function createGuestbookEntry(
  kv: GuestbookKv,
  input: NewGuestbookInput,
): Promise<GuestbookEntry> {
  const now = Date.now()
  const id = `${now.toString(36)}${randomBase36(4)}`
  const entry: GuestbookEntry = {
    id,
    createdAt: new Date(now).toISOString(),
    name: input.name,
    website: input.website,
    location: input.location,
    country: normalizeCountry(input.country),
    currently: input.currently,
    message: input.message,
    emblem: input.emblem,
    ink: input.ink,
    seed: randomSeed(),
    pinned: false,
    status: 'published',
    reactions: {},
    reply: null,
  }
  await kv.put(`${ENTRY_KEY_PREFIX}${id}`, JSON.stringify(entry))
  return entry
}

export async function reactToEntry(
  kv: GuestbookKv,
  id: string,
  sticker: StickerId,
): Promise<GuestbookEntry | null> {
  if (!/^[a-z0-9]{4,24}$/.test(id)) return null
  if (!STICKER_IDS.has(sticker)) return null
  const key = `${ENTRY_KEY_PREFIX}${id}`
  const raw = await kv.get(key, 'json')
  if (!isEntry(raw)) return null
  const entry = normalizeEntry(raw)
  if (entry.status === 'hidden') return null
  const next = Math.min(9999, (entry.reactions[sticker] ?? 0) + 1)
  const updated: GuestbookEntry = {
    ...entry,
    reactions: { ...entry.reactions, [sticker]: next },
  }
  await kv.put(key, JSON.stringify(updated))
  return updated
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'anonymous'
  )
}

/**
 * Coarse country from Cloudflare's edge metadata (no IP stored, no
 * geolocation prompt). Returns null for unknown/local requests.
 */
export function getClientCountry(request: Request): string | null {
  const cf = (request as Request & { cf?: { country?: string } }).cf
  return normalizeCountry(cf?.country || request.headers.get('cf-ipcountry'))
}

export async function applyRateLimit(
  env: GuestbookEnv,
  key: string,
): Promise<{ allowed: boolean; unavailable: boolean }> {
  if (!env.RATE_LIMITER) return { allowed: true, unavailable: true }
  try {
    const { success } = await env.RATE_LIMITER.limit({ key })
    return { allowed: success, unavailable: false }
  } catch (error) {
    console.warn('[guestbook] rate limiter unavailable', error)
    return { allowed: true, unavailable: true }
  }
}

function escapeHtml(value: string): string {
  return escapeXml(value)
}

function entryUrl(origin: string, entry: GuestbookEntry): string {
  return `${origin}${GUESTBOOK_PATH}#entry-${entry.id}`
}

function reactionSummary(entry: GuestbookEntry): string {
  return STICKERS.filter((sticker) => (entry.reactions[sticker.id] ?? 0) > 0)
    .map((sticker) => `${sticker.emoji} ${entry.reactions[sticker.id]}`)
    .join(' ')
}

export function renderEntryHtml(entry: GuestbookEntry, origin: string): string {
  const emblem = getEmblem(entry.emblem)
  const ink = getInk(entry.ink)
  const parts = [
    `<p><strong>${escapeHtml(entry.name)}</strong>${entry.location ? ` · ${escapeHtml(entry.location)}` : ''}</p>`,
    `<blockquote><p>${escapeHtml(entry.message).replace(/\n/g, '<br>')}</p></blockquote>`,
  ]
  if (entry.currently) parts.push(`<p>Currently reading/watching: ${escapeHtml(entry.currently)}</p>`)
  if (entry.reply?.text) parts.push(`<p><strong>Note from Sadman:</strong> ${escapeHtml(entry.reply.text)}</p>`)
  const stickers = reactionSummary(entry)
  if (stickers) parts.push(`<p>${escapeHtml(stickers)}</p>`)
  parts.push(
    `<p><small>${escapeHtml(emblem.label)} · ink ${escapeHtml(ink.label)} · <a href="${escapeHtml(entryUrl(origin, entry))}">View passport page</a></small></p>`,
  )
  return parts.join('\n')
}

export function renderEntryText(entry: GuestbookEntry): string {
  const lines = [
    `${entry.name}${entry.location ? ` (${entry.location})` : ''} — ${entry.createdAt}`,
    entry.message,
  ]
  if (entry.currently) lines.push(`Currently reading/watching: ${entry.currently}`)
  if (entry.reply?.text) lines.push(`Note from Sadman: ${entry.reply.text}`)
  const stickers = reactionSummary(entry)
  if (stickers) lines.push(stickers)
  return lines.join('\n')
}

export function buildGuestbookRssXml(entries: GuestbookEntry[], origin: string): string {
  const published = entries.filter((entry) => entry.status !== 'hidden')
  const latest = published.reduce((max, entry) => {
    const time = new Date(entry.createdAt).valueOf()
    return time > max ? time : max
  }, 0)
  const items = published
    .slice(0, 60)
    .map((entry) => {
      const link = entryUrl(origin, entry)
      const title = `${entry.name}${entry.location ? ` from ${entry.location}` : ''} stamped the guestbook`
      const body = renderEntryHtml(entry, origin).replace(/]]>/g, ']]]]><![CDATA[>')
      const categories = [
        `<category>${escapeXml(getEmblem(entry.emblem).label)}</category>`,
        entry.location ? `<category>${escapeXml(entry.location)}</category>` : '',
      ]
        .filter(Boolean)
        .join('')
      return [
        '<item>',
        `<title>${escapeXml(title)}</title>`,
        `<link>${escapeXml(link)}</link>`,
        `<guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `<pubDate>${new Date(entry.createdAt).toUTCString()}</pubDate>`,
        `<dc:creator>${escapeXml(entry.name)}</dc:creator>`,
        `<description>${escapeXml(entry.message.slice(0, 300))}</description>`,
        `<content:encoded><![CDATA[${body}]]></content:encoded>`,
        categories,
        '</item>',
      ].join('')
    })
    .join('\n    ')

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Sadman's Guestbook</title>
    <link>${origin}${GUESTBOOK_PATH}</link>
    <description>Stamps and notes from travelers who visited sadman.ca.</description>
    <language>en-us</language>
    <generator>Astro</generator>
    <atom:link href="${origin}/guestbook/feed.xml" rel="self" type="application/rss+xml"/>
    ${latest > 0 ? `<lastBuildDate>${new Date(latest).toUTCString()}</lastBuildDate>` : ''}
    <image>
      <url>${origin}/og/site.png</url>
      <title>Sadman's Guestbook</title>
      <link>${origin}${GUESTBOOK_PATH}</link>
    </image>
    ${items}
  </channel>
</rss>
`
}

export function buildGuestbookJsonFeed(entries: GuestbookEntry[], origin: string) {
  const published = entries.filter((entry) => entry.status !== 'hidden').slice(0, 100)
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: "Sadman's Guestbook",
    home_page_url: `${origin}${GUESTBOOK_PATH}`,
    feed_url: `${origin}/guestbook/feed.json`,
    description: 'Stamps and notes from travelers who visited sadman.ca.',
    language: 'en-US',
    icon: `${origin}/android-chrome-512x512.png`,
    favicon: `${origin}/favicon-32x32.png`,
    authors: [{ name: 'Sadman Hossain', url: `${origin}/about/` }],
    items: published.map((entry) => {
      const link = entryUrl(origin, entry)
      const emblem = getEmblem(entry.emblem)
      const tags = [emblem.label.toLowerCase()]
      if (entry.location) tags.push(entry.location)
      return {
        id: link,
        url: link,
        title: `${entry.name} stamped the guestbook`,
        summary: entry.message.slice(0, 200),
        content_html: renderEntryHtml(entry, origin),
        content_text: renderEntryText(entry),
        date_published: entry.createdAt,
        tags,
        authors: [{ name: entry.name, url: entry.website || undefined }],
      }
    }),
  }
}

export function getGuestbookEmblemLabels() {
  return EMBLEMS.map((emblem) => emblem.id)
}

export function getGuestbookStickerLabels() {
  return STICKERS.map((sticker) => sticker.id)
}

export function getStickerDef(id: string) {
  return getSticker(id)
}
