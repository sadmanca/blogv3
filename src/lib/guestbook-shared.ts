export type EmblemId =
  | 'star'
  | 'book'
  | 'film'
  | 'coffee'
  | 'code'
  | 'plane'
  | 'moon'
  | 'heart'
export type InkId = 'violet' | 'teal' | 'crimson' | 'amber' | 'navy'
export type StickerId = 'sparkle' | 'heart' | 'coffee' | 'books' | 'film' | 'bulb'

export interface EmblemDef {
  id: EmblemId
  label: string
  icon: string
  body: string
}

export interface InkDef {
  id: InkId
  label: string
  color: string
}

export interface StickerDef {
  id: StickerId
  emoji: string
  label: string
}

export interface GuestbookReply {
  text: string
  updatedAt: string
}

export interface GuestbookEntry {
  id: string
  createdAt: string
  name: string
  website: string | null
  location: string | null
  /** Coarse country inferred from Cloudflare edge headers at sign time (ISO 3166-1 alpha-2). */
  country?: string | null
  currently: string | null
  message: string
  emblem: EmblemId
  ink: InkId
  seed: number
  pinned: boolean
  status: 'published' | 'hidden'
  reactions: Record<string, number>
  reply?: GuestbookReply | null
}

export interface PublicEntry {
  id: string
  createdAt: string
  name: string
  website: string | null
  location: string | null
  country?: string | null
  currently: string | null
  message: string
  emblem: EmblemId
  ink: InkId
  seed: number
  pinned: boolean
  reactions: Record<string, number>
  reply?: GuestbookReply | null
}

export interface GuestbookStats {
  total: number
  places: number
  countries: number
  reactions: number
  emblems: Record<string, number>
  years: Record<string, number>
}

export function getCountryFlag(code: string | null | undefined): string {
  if (!code || !/^[a-z]{2}$/i.test(code)) return '🌐'
  return String.fromCodePoint(
    ...[...code.toUpperCase()].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65),
  )
}

export interface GuestbookPayload {
  entries: PublicEntry[]
  stats: GuestbookStats
  serverTime?: number
}

export const EMBLEMS: EmblemDef[] = [
  {
    id: 'star',
    label: 'Stargazer',
    icon: 'lucide:star',
    body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>',
  },
  {
    id: 'book',
    label: 'Bookworm',
    icon: 'lucide:book-open',
    body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 7v14m-9-3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4a4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3a3 3 0 0 0-3-3z"/>',
  },
  {
    id: 'film',
    label: 'Film buff',
    icon: 'lucide:film',
    body: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18M3 7.5h4M3 12h18M3 16.5h4M17 3v18m0-13.5h4m-4 9h4"/></g>',
  },
  {
    id: 'coffee',
    label: 'Coffee person',
    icon: 'lucide:coffee',
    body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 2v2m4-2v2m2 4a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1M6 2v2"/>',
  },
  {
    id: 'code',
    label: 'Builder',
    icon: 'lucide:code-xml',
    body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m18 16l4-4l-4-4M6 8l-4 4l4 4m8.5-12l-5 16"/>',
  },
  {
    id: 'plane',
    label: 'Wanderer',
    icon: 'lucide:plane',
    body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8L4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1l3 2l2 3l1-1v-3l3-2l3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2"/>',
  },
  {
    id: 'moon',
    label: 'Night owl',
    icon: 'lucide:moon',
    body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
  },
  {
    id: 'heart',
    label: 'Kind soul',
    icon: 'lucide:heart',
    body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676a.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
  },
]

export const INKS: InkDef[] = [
  { id: 'violet', label: 'Violet', color: '#5b4bdb' },
  { id: 'teal', label: 'Teal', color: '#0f766e' },
  { id: 'crimson', label: 'Crimson', color: '#b91c1c' },
  { id: 'amber', label: 'Amber', color: '#b45309' },
  { id: 'navy', label: 'Navy', color: '#1d4ed8' },
]

export const STICKERS: StickerDef[] = [
  { id: 'sparkle', emoji: '✨', label: 'Sparkle' },
  { id: 'heart', emoji: '❤️', label: 'Love' },
  { id: 'coffee', emoji: '☕', label: 'Coffee' },
  { id: 'books', emoji: '📚', label: 'Reading' },
  { id: 'film', emoji: '🎬', label: 'Movie' },
  { id: 'bulb', emoji: '💡', label: 'Insight' },
]

export const EMBLEM_IDS: Set<string> = new Set(EMBLEMS.map((emblem) => emblem.id))
export const INK_IDS: Set<string> = new Set(INKS.map((ink) => ink.id))
export const STICKER_IDS: Set<string> = new Set(STICKERS.map((sticker) => sticker.id))

export function getEmblem(id: string | undefined | null): EmblemDef {
  return EMBLEMS.find((emblem) => emblem.id === id) ?? EMBLEMS[0]
}

export function getInk(id: string | undefined | null): InkDef {
  return INKS.find((ink) => ink.id === id) ?? INKS[0]
}

export function getSticker(id: string | undefined | null): StickerDef | undefined {
  return STICKERS.find((sticker) => sticker.id === id)
}

export function hashString(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function initialsFor(name: string): string {
  const words = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return '??'
  const characters = words
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase()
  return characters || '??'
}

export function sanitizeMrzPart(value: string, maxLength: number): string {
  const cleaned = String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '<')
    .replace(/^<+|<+$/g, '')
  return cleaned.slice(0, maxLength)
}

export function formatStampDate(iso: string | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso)
  if (Number.isNaN(date.valueOf())) return 'JAN 2026'
  const month = date
    .toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
    .toUpperCase()
  return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`
}

export function formatEntryDate(iso: string | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso)
  if (Number.isNaN(date.valueOf())) return ''
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function buildMrz(entry: { id: string; name: string; createdAt: string }): [string, string] {
  const namePart = sanitizeMrzPart(entry.name, 24)
  const idPart = sanitizeMrzPart(entry.id, 10)
  const date = new Date(entry.createdAt)
  const yy = String(Number.isNaN(date.valueOf()) ? 26 : date.getUTCFullYear() % 100).padStart(2, '0')
  const mm = String(Number.isNaN(date.valueOf()) ? 1 : date.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(Number.isNaN(date.valueOf()) ? 1 : date.getUTCDate()).padStart(2, '0')
  const line1 = `P<SADM<VISITOR<<${namePart}`.padEnd(44, '<').slice(0, 44)
  const line2 = `E${idPart}<<SADMAN<CA<<${yy}${mm}${dd}<<<<<<<`.padEnd(44, '<').slice(0, 44)
  return [line1, line2]
}

function seedNumber(seed: number): number {
  return Math.abs(Math.trunc(Number.isFinite(seed) ? seed : 0))
}

/**
 * Deterministic SVG rubber stamp. The shape, rotation, and decorations come
 * from the entry seed; the ink color and emblem are visitor-selected.
 */
export function renderStampSvg(input: {
  uid: string
  seed: number
  ink: InkId | string
  emblem: EmblemId | string
  dateLabel: string
}): string {
  const seed = seedNumber(input.seed)
  const ink = getInk(input.ink)
  const emblem = getEmblem(input.emblem)
  const safeUid = String(input.uid || 'stamp').replace(/[^a-zA-Z0-9_-]/g, '')
  const shape = seed % 3
  const rotation = ((seed >>> 3) % 13) - 6
  const dateLabel = escapeXml(input.dateLabel)
  const color = ink.color
  const emblemGroup = (x: number, y: number, scale: number) =>
    `<g transform="translate(${x} ${y}) scale(${scale})" stroke-width="2" fill="none">${emblem.body}</g>`

  if (shape === 0) {
    const topId = `gb-arc-top-${safeUid}`
    const bottomId = `gb-arc-bot-${safeUid}`
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 132" role="img" aria-hidden="true" style="color:${color}">
      <defs>
        <path id="${topId}" d="M 23 68 A 43 43 0 0 1 109 68" />
        <path id="${bottomId}" d="M 25 76 A 41 41 0 0 0 107 76" />
      </defs>
      <g transform="rotate(${rotation} 66 66)" fill="none">
        <circle cx="66" cy="66" r="60" stroke="${color}" stroke-width="3.4"/>
        <circle cx="66" cy="66" r="53" stroke="${color}" stroke-width="1.1"/>
        <text fill="${color}" font-family="'Bricolage Grotesque', ui-sans-serif, sans-serif" font-size="7.4" font-weight="700" letter-spacing="0.9">
          <textPath href="#${topId}" startOffset="50%" text-anchor="middle">SADMAN.CA • VISITOR PASSPORT •</textPath>
        </text>
        <text fill="${color}" font-family="'Bricolage Grotesque', ui-sans-serif, sans-serif" font-size="6.8" font-weight="700" letter-spacing="1.6">
          <textPath href="#${bottomId}" startOffset="50%" text-anchor="middle">ADMITTED • ADMITTED •</textPath>
        </text>
        ${emblemGroup(48, 46, 1.5)}
        <text x="66" y="93" text-anchor="middle" fill="${color}" font-family="'Inter', ui-sans-serif, sans-serif" font-size="7.2" font-weight="700" letter-spacing="0.5">${dateLabel}</text>
        ${seed % 2 === 0 ? `<circle cx="66" cy="17.5" r="1.7" fill="${color}"/><circle cx="66" cy="114.5" r="1.7" fill="${color}"/>` : ''}
      </g>
    </svg>`
  }

  if (shape === 1) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 132" role="img" aria-hidden="true" style="color:${color}">
      <g transform="rotate(${rotation} 66 66)" fill="none">
        <rect x="5" y="25" width="122" height="82" rx="11" stroke="${color}" stroke-width="3.2"/>
        <rect x="10" y="30" width="112" height="72" rx="7" stroke="${color}" stroke-width="1.1"/>
        ${emblemGroup(22, 52, 1.25)}
        <line x1="63" y1="34" x2="63" y2="98" stroke="${color}" stroke-width="1.1" stroke-dasharray="2.5 2.5"/>
        <text x="90" y="50" text-anchor="middle" fill="${color}" font-family="'Bricolage Grotesque', ui-sans-serif, sans-serif" font-size="11.5" font-weight="800" letter-spacing="0.9">ADMITTED</text>
        <text x="90" y="63" text-anchor="middle" fill="${color}" font-family="'Inter', ui-sans-serif, sans-serif" font-size="6.4" font-weight="700" letter-spacing="1.2">SADMAN.CA</text>
        <text x="90" y="78" text-anchor="middle" fill="${color}" font-family="'Inter', ui-sans-serif, sans-serif" font-size="7.4" font-weight="700" letter-spacing="0.4">${dateLabel}</text>
        <text x="90" y="91" text-anchor="middle" fill="${color}" font-family="'Inter', ui-sans-serif, sans-serif" font-size="6" font-weight="600" letter-spacing="1">VISITOR PASSPORT</text>
      </g>
    </svg>`
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 132" role="img" aria-hidden="true" style="color:${color}">
    <g transform="rotate(${rotation} 66 66)" fill="none">
      <polygon points="66,5 115,33 115,99 66,127 17,99 17,33" stroke="${color}" stroke-width="3.2" stroke-linejoin="round"/>
      <polygon points="66,11 110,36 110,96 66,121 22,96 22,36" stroke="${color}" stroke-width="1.1" stroke-linejoin="round"/>
      <text x="66" y="36" text-anchor="middle" fill="${color}" font-family="'Bricolage Grotesque', ui-sans-serif, sans-serif" font-size="8.2" font-weight="800" letter-spacing="1.2">SADMAN.CA</text>
      ${emblemGroup(48, 44, 1.5)}
      <text x="66" y="91" text-anchor="middle" fill="${color}" font-family="'Inter', ui-sans-serif, sans-serif" font-size="7.1" font-weight="700" letter-spacing="0.4">${dateLabel}</text>
      <text x="66" y="103" text-anchor="middle" fill="${color}" font-family="'Inter', ui-sans-serif, sans-serif" font-size="6.2" font-weight="700" letter-spacing="1.6">ADMITTED</text>
    </g>
  </svg>`
}

/** Deterministic procedural passport portrait/avatar from the visitor's name hash. */
export function renderPortraitSvg(input: {
  name: string
  seed: number
  ink: InkId | string
}): string {
  const seed = seedNumber(input.seed)
  const ink = getInk(input.ink)
  const initials = escapeXml(initialsFor(input.name))
  const emblem = getEmblem(EMBLEMS[seed % EMBLEMS.length].id)
  const color = ink.color
  const variant = seed % 3
  let pattern = ''
  if (variant === 0) {
    pattern = `<g stroke="${color}" fill="none" opacity="0.22" stroke-width="1.1">
      <circle cx="32" cy="40" r="12"/><circle cx="32" cy="40" r="22"/><circle cx="32" cy="40" r="32"/>
    </g>`
  } else if (variant === 1) {
    pattern = `<g stroke="${color}" opacity="0.2" stroke-width="1.1">
      <path d="M-8 16 L72 0M-8 32 L72 16M-8 48 L72 32M-8 64 L72 48M-8 80 L72 64" fill="none"/>
    </g>`
  } else {
    pattern = `<g fill="${color}" opacity="0.24">
      <circle cx="12" cy="14" r="1.6"/><circle cx="52" cy="12" r="1.1"/><circle cx="8" cy="66" r="1.2"/>
      <circle cx="56" cy="68" r="1.7"/><circle cx="20" cy="72" r="1"/><circle cx="44" cy="70" r="1.3"/>
    </g>`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 80" role="img" aria-hidden="true">
    <rect width="64" height="80" fill="#ece6d8"/>
    ${pattern}
    <rect x="0.75" y="0.75" width="62.5" height="78.5" fill="none" stroke="#928a7a" stroke-width="1.5"/>
    <text x="32" y="49" text-anchor="middle" font-family="'Bricolage Grotesque', ui-sans-serif, sans-serif" font-size="26" font-weight="800" fill="#24212b" letter-spacing="-1">${initials}</text>
    <g transform="translate(45 57) scale(0.58)" opacity="0.75" style="color:${color}" fill="none">${emblem.body}</g>
  </svg>`
}
