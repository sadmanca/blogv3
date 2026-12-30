export type SeasonalEffect = 'fall' | 'rise' | 'twinkle' | 'burst'

export type SeasonalTheme = {
  id: string
  name: string
  emoji: string
  description: string
  effect: SeasonalEffect
  glyphs: string[]
  accent: string
  /** Higher priority wins when multiple themes match the same day. */
  priority: number
  match: (date: Date) => boolean
}

/**
 * Optional personal birthday (MM-DD) for a tiny birthday banner. Left blank
 * until provided; the site-iversary (Aug 17, first post) always runs.
 */
export const PERSONAL_BIRTHDAY_MONTH_DAY = ''

const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

const pad2 = (value: number) => String(value).padStart(2, '0')
const dateKey = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
const monthDayNumber = (date: Date) => (date.getMonth() + 1) * 100 + date.getDate()

const fixed = (month: number, day: number) => (date: Date) =>
  date.getMonth() === month - 1 && date.getDate() === day

const oneOfKeys = (keys: string[]) => (date: Date) => keys.includes(dateKey(date))

const span = (fromMonth: number, fromDay: number, toMonth: number, toDay: number) => {
  const from = fromMonth * 100 + fromDay
  const to = toMonth * 100 + toDay
  return (date: Date) => {
    const md = monthDayNumber(date)
    return from <= to ? md >= from && md <= to : md >= from || md <= to
  }
}

const spanRanges = (ranges: [string, string][]) => (date: Date) => {
  const key = dateKey(date)
  return ranges.some(([start, end]) => key >= start && key <= end)
}

const nthWeekday = (month: number, weekday: number, n: number) => (date: Date) => {
  if (date.getMonth() !== month - 1) return false
  const firstWeekday = new Date(date.getFullYear(), month - 1, 1).getDay()
  const day = 1 + ((weekday - firstWeekday + 7) % 7) + (n - 1) * 7
  return date.getDate() === day
}

const lastWeekday = (month: number, weekday: number) => (date: Date) => {
  if (date.getMonth() !== month - 1) return false
  const lastDate = new Date(date.getFullYear(), month, 0)
  const lastDay = lastDate.getDate()
  const target = lastDay - ((lastDate.getDay() - weekday + 7) % 7)
  return date.getDate() === target
}

const weekdayBefore = (month: number, day: number, weekday: number) => (date: Date) => {
  if (date.getMonth() !== month - 1) return false
  const anchor = new Date(date.getFullYear(), month - 1, day)
  const diff = (anchor.getDay() - weekday + 7) % 7 || 7
  const target = new Date(date.getFullYear(), month - 1, day - diff)
  return date.getDate() === target.getDate() && date.getMonth() === target.getMonth()
}

function easterSunday(year: number): Date {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(year, month - 1, day)
}

const relativeToEaster = (offsetDays: number) => (date: Date) => {
  const easter = easterSunday(date.getFullYear())
  const target = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + offsetDays)
  return (
    date.getFullYear() === target.getFullYear() &&
    date.getMonth() === target.getMonth() &&
    date.getDate() === target.getDate()
  )
}

const dayOfYear = (date: Date) => {
  const start = new Date(date.getFullYear(), 0, 0)
  return Math.floor((date.valueOf() - start.valueOf()) / 86400000)
}

const firstFriday = (month: number) => nthWeekday(month, 5, 1)
const thirdSunday = (month: number) => nthWeekday(month, 0, 3)

const T = (theme: SeasonalTheme) => theme

export const SEASONAL_THEMES: SeasonalTheme[] = [
  // ── Year-end / New Year ──
  T({
    id: 'new-year',
    name: "New Year's Day",
    emoji: '🎆',
    description: 'Fireworks and fresh starts for the first day of the year.',
    effect: 'burst',
    glyphs: ['✨', '🎆', '🎇', '🥂', '⭐'],
    accent: '#f5c451',
    priority: 9,
    match: fixed(1, 1),
  }),
  T({
    id: 'new-year-eve',
    name: "New Year's Eve",
    emoji: '🥂',
    description: 'A starry countdown to midnight on December 31.',
    effect: 'burst',
    glyphs: ['🎆', '🥂', '✨', '🎇'],
    accent: '#f5c451',
    priority: 9,
    match: fixed(12, 31),
  }),
  T({
    id: 'twixmas',
    name: 'Twixmas',
    emoji: '❄️',
    description: 'The cozy limbo between Christmas and New Year.',
    effect: 'fall',
    glyphs: ['❄️', '✨', '🎄', '⭐'],
    accent: '#93c5fd',
    priority: 3,
    match: span(12, 27, 12, 30),
  }),

  // ── Winter / January ──
  T({
    id: 'winter',
    name: 'Winter',
    emoji: '❄️',
    description: 'Snowflake season — a quiet winter backdrop.',
    effect: 'fall',
    glyphs: ['❄️', '❅', '❆', '✦'],
    accent: '#93c5fd',
    priority: 0,
    match: span(12, 21, 3, 19),
  }),
  T({
    id: 'mlk-day',
    name: 'Martin Luther King Jr. Day',
    emoji: '🕊️',
    description: 'A quiet tribute on the third Monday of January.',
    effect: 'twinkle',
    glyphs: ['🕊️', '✨', '⭐'],
    accent: '#60a5fa',
    priority: 4,
    match: nthWeekday(1, 1, 3),
  }),
  T({
    id: 'hugging-day',
    name: 'National Hugging Day',
    emoji: '🤗',
    description: 'A warm hug of hearts on January 21.',
    effect: 'fall',
    glyphs: ['🤗', '💛', '💖'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(1, 21),
  }),
  T({
    id: 'data-privacy-day',
    name: 'Data Privacy Day',
    emoji: '🔐',
    description: 'A tiny nod to privacy and mindful data sharing.',
    effect: 'twinkle',
    glyphs: ['🔐', '🛡️', '✨'],
    accent: '#38bdf8',
    priority: 4,
    match: fixed(1, 28),
  }),

  // ── February ──
  T({
    id: 'groundhog-day',
    name: 'Groundhog Day',
    emoji: '🐿️',
    description: 'Six more weeks of winter, or maybe an early spring.',
    effect: 'fall',
    glyphs: ['🐿️', '🌱', '❄️'],
    accent: '#8a6f4d',
    priority: 5,
    match: fixed(2, 2),
  }),
  T({
    id: 'pizza-day',
    name: 'World Pizza Day',
    emoji: '🍕',
    description: 'A slice of celebration on February 9.',
    effect: 'fall',
    glyphs: ['🍕', '🧀', '✨'],
    accent: '#ef4444',
    priority: 5,
    match: fixed(2, 9),
  }),
  T({
    id: 'women-in-science',
    name: 'Women and Girls in Science Day',
    emoji: '🔬',
    description: 'Celebrating women and girls in science on February 11.',
    effect: 'twinkle',
    glyphs: ['🔬', '🧪', '✨', '💜'],
    accent: '#a855f7',
    priority: 5,
    match: fixed(2, 11),
  }),
  T({
    id: 'radio-day',
    name: 'World Radio Day',
    emoji: '📻',
    description: 'Static, signals, and songs for World Radio Day.',
    effect: 'twinkle',
    glyphs: ['📻', '🎙️', '🎵'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(2, 13),
  }),
  T({
    id: 'valentines',
    name: "Valentine's Day",
    emoji: '💖',
    description: 'Hearts and love notes for Valentine’s Day.',
    effect: 'fall',
    glyphs: ['💖', '❤️', '💌', '🌹', '💕'],
    accent: '#e5484d',
    priority: 8,
    match: fixed(2, 14),
  }),
  T({
    id: 'kindness-day',
    name: 'Random Acts of Kindness Day',
    emoji: '💛',
    description: 'A little extra kindness on February 17.',
    effect: 'twinkle',
    glyphs: ['✨', '💛', '🤝'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(2, 17),
  }),
  T({
    id: 'family-day',
    name: 'Family Day',
    emoji: '🏡',
    description: 'A warm Ontario long weekend in February.',
    effect: 'fall',
    glyphs: ['💛', '🏡', '❤️', '✨'],
    accent: '#f59e0b',
    priority: 4,
    match: nthWeekday(2, 1, 3),
  }),
  T({
    id: 'mother-language-day',
    name: 'International Mother Language Day',
    emoji: '📖',
    description: 'Celebrating mother tongues and the words that carry home — February 21.',
    effect: 'fall',
    glyphs: ['📖', '🪶', '🌺', '✨'],
    accent: '#1f8a5b',
    priority: 6,
    match: fixed(2, 21),
  }),
  T({
    id: 'leap-day',
    name: 'Leap Day',
    emoji: '⏳',
    description: 'A bonus day that only appears every four years.',
    effect: 'twinkle',
    glyphs: ['⏳', '🐸', '✨', '⏰'],
    accent: '#7c6cf2',
    priority: 9,
    match: fixed(2, 29),
  }),

  // ── March ──
  T({
    id: 'womens-day',
    name: "International Women's Day",
    emoji: '💜',
    description: 'Celebrating women and girls on March 8.',
    effect: 'twinkle',
    glyphs: ['💜', '🌸', '✨', '♀️'],
    accent: '#a855f7',
    priority: 6,
    match: fixed(3, 8),
  }),
  T({
    id: 'pi-day',
    name: 'Pi Day',
    emoji: '🥧',
    description: '3.14159… a day for math and pie on March 14.',
    effect: 'twinkle',
    glyphs: ['🥧', 'π', '✨', '🔢'],
    accent: '#b45309',
    priority: 6,
    match: fixed(3, 14),
  }),
  T({
    id: 'st-patricks',
    name: "St. Patrick's Day",
    emoji: '🍀',
    description: 'Clovers, green, and a little luck on March 17.',
    effect: 'fall',
    glyphs: ['🍀', '🌈', '💚', '🪙'],
    accent: '#2f9e44',
    priority: 7,
    match: fixed(3, 17),
  }),
  T({
    id: 'spring-equinox',
    name: 'First Day of Spring',
    emoji: '🌸',
    description: 'Blossoms and petals for the March equinox.',
    effect: 'fall',
    glyphs: ['🌸', '🌷', '🌱', '🦋'],
    accent: '#ec4899',
    priority: 5,
    match: fixed(3, 20),
  }),
  T({
    id: 'happiness-day',
    name: 'International Day of Happiness',
    emoji: '😊',
    description: 'A little joy on March 20.',
    effect: 'twinkle',
    glyphs: ['😊', '✨', '🌈', '💛'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(3, 20),
  }),
  T({
    id: 'nowruz',
    name: 'Nowruz',
    emoji: '🌱',
    description: 'Persian New Year and the arrival of spring.',
    effect: 'fall',
    glyphs: ['🌱', '🌷', '✨', '🪞'],
    accent: '#16a34a',
    priority: 6,
    match: fixed(3, 20),
  }),
  T({
    id: 'poetry-day',
    name: 'World Poetry Day',
    emoji: '📜',
    description: 'Verses, quills, and petals for March 21.',
    effect: 'fall',
    glyphs: ['📜', '🪶', '🌸', '✨'],
    accent: '#8b5cf6',
    priority: 5,
    match: fixed(3, 21),
  }),
  T({
    id: 'water-day',
    name: 'World Water Day',
    emoji: '💧',
    description: 'Bubbles and waves for World Water Day on March 22.',
    effect: 'rise',
    glyphs: ['💧', '🫧', '🌊'],
    accent: '#0ea5e9',
    priority: 5,
    match: fixed(3, 22),
  }),
  T({
    id: 'holi',
    name: 'Holi',
    emoji: '🎨',
    description: 'The festival of colours — throw some joy in the air.',
    effect: 'burst',
    glyphs: ['🎨', '🌈', '✨', '💜', '💛', '💚'],
    accent: '#ec4899',
    priority: 8,
    match: oneOfKeys(['2026-03-04', '2027-03-22', '2028-03-11', '2029-03-01', '2030-03-20']),
  }),
  T({
    id: 'ramadan',
    name: 'Ramadan',
    emoji: '🌙',
    description: 'A quiet crescent moon for the month of Ramadan.',
    effect: 'twinkle',
    glyphs: ['🌙', '✨', '🏮', '⭐'],
    accent: '#8b5cf6',
    priority: 5,
    match: spanRanges([
      ['2026-02-18', '2026-03-19'],
      ['2027-02-08', '2027-03-09'],
      ['2028-01-28', '2028-02-25'],
      ['2029-01-16', '2029-02-13'],
      ['2030-01-06', '2030-02-03'],
    ]),
  }),
  T({
    id: 'eid-al-fitr',
    name: 'Eid al-Fitr',
    emoji: '🌙',
    description: 'Celebrating the end of Ramadan with lanterns and sweets.',
    effect: 'twinkle',
    glyphs: ['🌙', '✨', '🏮', '⭐'],
    accent: '#22c55e',
    priority: 8,
    match: oneOfKeys(['2026-03-20', '2027-03-10', '2028-02-26', '2029-02-14', '2030-02-04']),
  }),
  T({
    id: 'april-fools',
    name: "April Fools' Day",
    emoji: '🃏',
    description: 'Playful confetti and a wink on April 1.',
    effect: 'burst',
    glyphs: ['🃏', '🎉', '🤡', '✨'],
    accent: '#f59e0b',
    priority: 7,
    match: fixed(4, 1),
  }),

  // ── April ──
  T({
    id: 'easter',
    name: 'Easter',
    emoji: '🐣',
    description: 'Pastel petals and springtime wishes for Easter Sunday.',
    effect: 'fall',
    glyphs: ['🐣', '🌷', '🥚', '🌸', '🐰'],
    accent: '#f472b6',
    priority: 8,
    match: relativeToEaster(0),
  }),
  T({
    id: 'good-friday',
    name: 'Good Friday',
    emoji: '🕊️',
    description: 'A quiet spring day before Easter.',
    effect: 'twinkle',
    glyphs: ['🕊️', '✨', '🌿'],
    accent: '#94a3b8',
    priority: 6,
    match: relativeToEaster(-2),
  }),
  T({
    id: 'easter-monday',
    name: 'Easter Monday',
    emoji: '🐰',
    description: 'One more day of springtime petals after Easter.',
    effect: 'fall',
    glyphs: ['🐰', '🌷', '🌸'],
    accent: '#f472b6',
    priority: 6,
    match: relativeToEaster(1),
  }),
  T({
    id: 'space-day',
    name: 'International Day of Human Space Flight',
    emoji: '🚀',
    description: 'Stars and rockets for Yuri’s Night on April 12.',
    effect: 'twinkle',
    glyphs: ['🚀', '🪐', '⭐', '🌙'],
    accent: '#4f46e5',
    priority: 5,
    match: fixed(4, 12),
  }),
  T({
    id: 'vaisakhi',
    name: 'Vaisakhi',
    emoji: '🌾',
    description: 'Harvest celebrations and spring warmth.',
    effect: 'fall',
    glyphs: ['🌾', '✨', '🧡', '🌼'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(4, 13),
  }),
  T({
    id: 'earth-day',
    name: 'Earth Day',
    emoji: '🌍',
    description: 'Leaves, sprouts, and a little extra green on April 22.',
    effect: 'fall',
    glyphs: ['🌍', '🌱', '🌿', '💚', '🍃'],
    accent: '#16a34a',
    priority: 6,
    match: fixed(4, 22),
  }),
  T({
    id: 'book-day',
    name: 'World Book Day',
    emoji: '📚',
    description: 'A little bookish confetti for World Book Day on April 23.',
    effect: 'fall',
    glyphs: ['📚', '📖', '✨', '🪶'],
    accent: '#b45309',
    priority: 6,
    match: fixed(4, 23),
  }),

  // ── May ──
  T({
    id: 'may-day',
    name: 'May Day',
    emoji: '🌷',
    description: 'Flowers and spring petals for the first of May.',
    effect: 'fall',
    glyphs: ['🌷', '🌸', '🌼', '✨'],
    accent: '#ec4899',
    priority: 5,
    match: fixed(5, 1),
  }),
  T({
    id: 'star-wars-day',
    name: 'Star Wars Day',
    emoji: '⭐',
    description: 'May the Fourth be with you — a galaxy of stars.',
    effect: 'twinkle',
    glyphs: ['⭐', '🌌', '🚀', '✨'],
    accent: '#eab308',
    priority: 6,
    match: fixed(5, 4),
  }),
  T({
    id: 'cinco-de-mayo',
    name: 'Cinco de Mayo',
    emoji: '🎉',
    description: 'Festive confetti and music on May 5.',
    effect: 'burst',
    glyphs: ['🎉', '🌮', '🎺', '🎶'],
    accent: '#16a34a',
    priority: 5,
    match: fixed(5, 5),
  }),
  T({
    id: 'bee-day',
    name: 'World Bee Day',
    emoji: '🐝',
    description: 'Bees, blossoms, and honey on May 20.',
    effect: 'fall',
    glyphs: ['🐝', '🌸', '🍯', '🌻'],
    accent: '#eab308',
    priority: 5,
    match: fixed(5, 20),
  }),
  T({
    id: 'towel-day',
    name: 'Towel Day',
    emoji: '🛸',
    description: 'Don’t panic — a Hitchhiker’s Guide tribute on May 25.',
    effect: 'twinkle',
    glyphs: ['🛸', '🧣', '🌌', '✨'],
    accent: '#38bdf8',
    priority: 5,
    match: fixed(5, 25),
  }),
  T({
    id: 'mothers-day',
    name: "Mother's Day",
    emoji: '💐',
    description: 'Flowers and hearts for Mother’s Day.',
    effect: 'fall',
    glyphs: ['💐', '💖', '🌷', '🌹'],
    accent: '#ec4899',
    priority: 7,
    match: nthWeekday(5, 0, 2),
  }),
  T({
    id: 'victoria-day',
    name: 'Victoria Day',
    emoji: '🎆',
    description: 'A Canadian long weekend fit for fireworks.',
    effect: 'burst',
    glyphs: ['🎆', '🌷', '👑', '✨'],
    accent: '#a855f7',
    priority: 6,
    match: weekdayBefore(5, 25, 1),
  }),
  T({
    id: 'eid-al-adha',
    name: 'Eid al-Adha',
    emoji: '🌙',
    description: 'Festival of the Sacrifice — lanterns and gratitude.',
    effect: 'twinkle',
    glyphs: ['🌙', '✨', '🏮', '⭐'],
    accent: '#22c55e',
    priority: 8,
    match: oneOfKeys(['2026-05-27', '2027-05-17', '2028-05-05', '2029-04-24', '2030-04-13']),
  }),

  // ── June ──
  T({
    id: 'pride',
    name: 'Pride Month',
    emoji: '🌈',
    description: 'A rainbow of sparkles all through June.',
    effect: 'fall',
    glyphs: ['🌈', '✨', '💖', '💙', '💜'],
    accent: '#ec4899',
    priority: 2,
    match: span(6, 1, 6, 30),
  }),
  T({
    id: 'environment-day',
    name: 'World Environment Day',
    emoji: '🌿',
    description: 'Leaves and green for World Environment Day.',
    effect: 'fall',
    glyphs: ['🌿', '🌍', '💚', '🍃'],
    accent: '#16a34a',
    priority: 5,
    match: fixed(6, 5),
  }),
  T({
    id: 'ocean-day',
    name: 'World Oceans Day',
    emoji: '🌊',
    description: 'Bubbles and waves for World Oceans Day on June 8.',
    effect: 'rise',
    glyphs: ['🌊', '🐚', '🫧', '🐠'],
    accent: '#0ea5e9',
    priority: 5,
    match: fixed(6, 8),
  }),
  T({
    id: 'donut-day',
    name: 'National Donut Day',
    emoji: '🍩',
    description: 'Sprinkles and sweetness on the first Friday of June.',
    effect: 'fall',
    glyphs: ['🍩', '✨', '🍬'],
    accent: '#f472b6',
    priority: 5,
    match: firstFriday(6),
  }),
  T({
    id: 'fathers-day',
    name: "Father's Day",
    emoji: '💙',
    description: 'A warm blue wave for Father’s Day.',
    effect: 'fall',
    glyphs: ['💙', '👔', '🛠️', '✨'],
    accent: '#2563eb',
    priority: 7,
    match: thirdSunday(6),
  }),
  T({
    id: 'juneteenth',
    name: 'Juneteenth',
    emoji: '✨',
    description: 'Freedom, stars, and celebration on June 19.',
    effect: 'twinkle',
    glyphs: ['✨', '⭐', '❤️', '💛'],
    accent: '#dc2626',
    priority: 6,
    match: fixed(6, 19),
  }),
  T({
    id: 'summer-solstice',
    name: 'Summer Solstice',
    emoji: '☀️',
    description: 'The longest day of the year — sunshine and sunflower sparkles.',
    effect: 'twinkle',
    glyphs: ['☀️', '🌻', '🍉', '✨'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(6, 21),
  }),

  // ── July / August ──
  T({
    id: 'canada-day',
    name: 'Canada Day',
    emoji: '🍁',
    description: 'Maple leaves and fireworks for July 1.',
    effect: 'fall',
    glyphs: ['🍁', '🇨🇦', '❤️', '✨'],
    accent: '#dc2626',
    priority: 8,
    match: fixed(7, 1),
  }),
  T({
    id: 'independence-day',
    name: 'Independence Day',
    emoji: '🎆',
    description: 'Fireworks and stars for the Fourth of July.',
    effect: 'burst',
    glyphs: ['🎆', '⭐', '🇺🇸', '🎇'],
    accent: '#2563eb',
    priority: 7,
    match: fixed(7, 4),
  }),
  T({
    id: 'chocolate-day',
    name: 'World Chocolate Day',
    emoji: '🍫',
    description: 'A sweet little fall of chocolate on July 7.',
    effect: 'fall',
    glyphs: ['🍫', '✨', '🍬'],
    accent: '#78350f',
    priority: 5,
    match: fixed(7, 7),
  }),
  T({
    id: 'video-games-day',
    name: 'Video Games Day',
    emoji: '🎮',
    description: 'Pixel confetti for the gamers on July 8.',
    effect: 'fall',
    glyphs: ['🎮', '🕹️', '👾', '✨'],
    accent: '#22c55e',
    priority: 5,
    match: fixed(7, 8),
  }),
  T({
    id: 'emoji-day',
    name: 'World Emoji Day',
    emoji: '😀',
    description: 'A cascade of emoji for July 17.',
    effect: 'fall',
    glyphs: ['😀', '🎉', '😎', '🤩', '✨'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(7, 17),
  }),
  T({
    id: 'chess-day',
    name: 'International Chess Day',
    emoji: '♟️',
    description: 'Knights, rooks, and quiet strategy on July 20.',
    effect: 'fall',
    glyphs: ['♟️', '♞', '♜', '♛'],
    accent: '#6b7280',
    priority: 5,
    match: fixed(7, 20),
  }),
  T({
    id: 'ice-cream-day',
    name: 'National Ice Cream Day',
    emoji: '🍦',
    description: 'A sweet scoop for the third Sunday of July.',
    effect: 'fall',
    glyphs: ['🍦', '🍨', '✨'],
    accent: '#f472b6',
    priority: 5,
    match: nthWeekday(7, 0, 3),
  }),
  T({
    id: 'friend-day',
    name: 'International Friendship Day',
    emoji: '🤝',
    description: 'Hearts and high-fives for friends on July 30.',
    effect: 'fall',
    glyphs: ['🤝', '💛', '💖', '✨'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(7, 30),
  }),
  T({
    id: 'civic-holiday',
    name: 'Civic Holiday',
    emoji: '🏖️',
    description: 'An August long weekend with summer sunshine.',
    effect: 'burst',
    glyphs: ['☀️', '🏖️', '🍉', '✨'],
    accent: '#f59e0b',
    priority: 4,
    match: nthWeekday(8, 1, 1),
  }),
  T({
    id: 'cat-day',
    name: 'International Cat Day',
    emoji: '🐱',
    description: 'Paw prints and purrs for cats on August 8.',
    effect: 'fall',
    glyphs: ['🐱', '🐾', '💛', '🧶'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(8, 8),
  }),
  T({
    id: 'site-iversary',
    name: 'sadman.ca Site-iversary',
    emoji: '🎂',
    description: 'Happy birthday, sadman.ca! The first post went up on August 17, 2020.',
    effect: 'burst',
    glyphs: ['🎂', '🎉', '✨', '🎈', '💜'],
    accent: '#6854ff',
    priority: 9,
    match: fixed(8, 17),
  }),
  T({
    id: 'photo-day',
    name: 'World Photography Day',
    emoji: '📷',
    description: 'Snapshots and golden flashes on August 19.',
    effect: 'twinkle',
    glyphs: ['📷', '✨', '🌅', '📸'],
    accent: '#6366f1',
    priority: 5,
    match: fixed(8, 19),
  }),
  T({
    id: 'dog-day',
    name: 'International Dog Day',
    emoji: '🐶',
    description: 'Paws and happy tails for dogs on August 26.',
    effect: 'fall',
    glyphs: ['🐶', '🐾', '🦴', '💙'],
    accent: '#b45309',
    priority: 5,
    match: fixed(8, 26),
  }),

  // ── September ──
  T({
    id: 'literacy-day',
    name: 'International Literacy Day',
    emoji: '📚',
    description: 'Books and pencils for International Literacy Day on September 8.',
    effect: 'fall',
    glyphs: ['📚', '✏️', '✨', '📖'],
    accent: '#b45309',
    priority: 5,
    match: fixed(9, 8),
  }),
  T({
    id: 'programmers-day',
    name: "Programmers' Day",
    emoji: '💻',
    description: 'The 256th day of the year — a tiny bug-free celebration.',
    effect: 'fall',
    glyphs: ['💻', '⌨️', '🐛', '✨'],
    accent: '#22c55e',
    priority: 6,
    match: (date) => dayOfYear(date) === 256,
  }),
  T({
    id: 'pirate-day',
    name: 'Talk Like a Pirate Day',
    emoji: '🏴‍☠️',
    description: 'Ahoy! Pirates, parrots, and pieces of eight on September 19.',
    effect: 'fall',
    glyphs: ['🏴‍☠️', '🦜', '⚓', '🪙'],
    accent: '#92400e',
    priority: 5,
    match: fixed(9, 19),
  }),
  T({
    id: 'peace-day',
    name: 'International Day of Peace',
    emoji: '🕊️',
    description: 'Doves and olive leaves for September 21.',
    effect: 'twinkle',
    glyphs: ['🕊️', '🫒', '✨'],
    accent: '#0ea5e9',
    priority: 5,
    match: fixed(9, 21),
  }),
  T({
    id: 'autumn-equinox',
    name: 'First Day of Autumn',
    emoji: '🍂',
    description: 'Falling leaves and cozy colours for the September equinox.',
    effect: 'fall',
    glyphs: ['🍂', '🍁', '🌰', '🍃'],
    accent: '#d97706',
    priority: 5,
    match: fixed(9, 22),
  }),
  T({
    id: 'autumn',
    name: 'Autumn',
    emoji: '🍁',
    description: 'A gentle leaf-fall backdrop for the season.',
    effect: 'fall',
    glyphs: ['🍂', '🍁', '🍃'],
    accent: '#d97706',
    priority: 0,
    match: span(9, 22, 12, 20),
  }),
  T({
    id: 'mid-autumn',
    name: 'Mid-Autumn Festival',
    emoji: '🌕',
    description: 'Mooncakes, lanterns, and a bright full moon.',
    effect: 'twinkle',
    glyphs: ['🌕', '🏮', '🥮', '✨'],
    accent: '#f59e0b',
    priority: 8,
    match: oneOfKeys(['2026-09-25', '2027-09-15', '2028-10-03', '2029-09-22', '2030-09-12']),
  }),

  // ── October ──
  T({
    id: 'coffee-day',
    name: 'International Coffee Day',
    emoji: '☕',
    description: 'Warm coffee, beans, and steam on October 1.',
    effect: 'fall',
    glyphs: ['☕', '🫘', '✨'],
    accent: '#78350f',
    priority: 5,
    match: fixed(10, 1),
  }),
  T({
    id: 'world-animal-day',
    name: 'World Animal Day',
    emoji: '🐾',
    description: 'Paw prints and animal friends on October 4.',
    effect: 'fall',
    glyphs: ['🐾', '🐘', '🦊', '🐦'],
    accent: '#16a34a',
    priority: 5,
    match: fixed(10, 4),
  }),
  T({
    id: 'teachers-day',
    name: "World Teachers' Day",
    emoji: '🍎',
    description: 'Apples and books for the teachers on October 5.',
    effect: 'fall',
    glyphs: ['🍎', '📚', '✨', '🍏'],
    accent: '#dc2626',
    priority: 5,
    match: fixed(10, 5),
  }),
  T({
    id: 'mental-health-day',
    name: 'World Mental Health Day',
    emoji: '🌿',
    description: 'Soft leaves and calm breath for October 10.',
    effect: 'fall',
    glyphs: ['🌿', '💚', '✨'],
    accent: '#10b981',
    priority: 5,
    match: fixed(10, 10),
  }),
  T({
    id: 'thanksgiving-ca',
    name: 'Thanksgiving (Canada)',
    emoji: '🍂',
    description: 'Harvest colours for Canada’s Thanksgiving on the second Monday of October.',
    effect: 'fall',
    glyphs: ['🍂', '🦃', '🥧', '🍁'],
    accent: '#b45309',
    priority: 7,
    match: nthWeekday(10, 1, 2),
  }),
  T({
    id: 'halloween',
    name: 'Halloween',
    emoji: '🎃',
    description: 'Pumpkins, ghosts, and bats for spooky season.',
    effect: 'fall',
    glyphs: ['🎃', '👻', '🦇', '🕸️', '🍬'],
    accent: '#f97316',
    priority: 9,
    match: fixed(10, 31),
  }),
  T({
    id: 'diwali',
    name: 'Diwali',
    emoji: '🪔',
    description: 'Festival of Lights — diyas, sparkles, and brightness.',
    effect: 'twinkle',
    glyphs: ['🪔', '✨', '🎆', '💛'],
    accent: '#f59e0b',
    priority: 8,
    match: oneOfKeys(['2026-11-08', '2027-10-29', '2028-11-15', '2029-11-05', '2030-10-26']),
  }),

  // ── November ──
  T({
    id: 'bonfire-night',
    name: 'Bonfire Night',
    emoji: '🎆',
    description: 'Remember, remember — fireworks and sparklers on November 5.',
    effect: 'burst',
    glyphs: ['🎆', '✨', '🔥', '🎇'],
    accent: '#f97316',
    priority: 5,
    match: fixed(11, 5),
  }),
  T({
    id: 'remembrance-day',
    name: 'Remembrance Day',
    emoji: '🌺',
    description: 'A quiet poppy tribute on November 11.',
    effect: 'fall',
    glyphs: ['🌺', '🕊️'],
    accent: '#b91c1c',
    priority: 7,
    match: fixed(11, 11),
  }),
  T({
    id: 'kindness-nov',
    name: 'World Kindness Day',
    emoji: '💛',
    description: 'A little extra kindness and sparkle on November 13.',
    effect: 'twinkle',
    glyphs: ['💛', '✨', '🤗'],
    accent: '#f59e0b',
    priority: 5,
    match: fixed(11, 13),
  }),
  T({
    id: 'childrens-day',
    name: 'World Children’s Day',
    emoji: '🎈',
    description: 'Balloons and wonder for World Children’s Day on November 20.',
    effect: 'rise',
    glyphs: ['🎈', '🧸', '🌈', '✨'],
    accent: '#38bdf8',
    priority: 5,
    match: fixed(11, 20),
  }),
  T({
    id: 'tv-day',
    name: 'World Television Day',
    emoji: '📺',
    description: 'Popcorn and static for World Television Day on November 21.',
    effect: 'twinkle',
    glyphs: ['📺', '🍿', '✨'],
    accent: '#6366f1',
    priority: 5,
    match: fixed(11, 21),
  }),
  T({
    id: 'thanksgiving-us',
    name: 'Thanksgiving (US)',
    emoji: '🦃',
    description: 'Harvest leaves and pie for the fourth Thursday of November.',
    effect: 'fall',
    glyphs: ['🍂', '🦃', '🥧', '🍁'],
    accent: '#b45309',
    priority: 6,
    match: nthWeekday(11, 4, 4),
  }),

  // ── December ──
  T({
    id: 'hanukkah',
    name: 'Hanukkah',
    emoji: '🕯️',
    description: 'Eight nights of candles, light, and latkes.',
    effect: 'twinkle',
    glyphs: ['🕯️', '✨', '🕎', '💙'],
    accent: '#3b82f6',
    priority: 8,
    match: spanRanges([
      ['2026-12-04', '2026-12-12'],
      ['2027-12-24', '2028-01-01'],
      ['2028-12-12', '2028-12-20'],
      ['2029-12-01', '2029-12-09'],
      ['2030-12-20', '2030-12-28'],
    ]),
  }),
  T({
    id: 'winter-solstice',
    name: 'Winter Solstice',
    emoji: '🌙',
    description: 'The longest night — snow, stars, and quiet light.',
    effect: 'fall',
    glyphs: ['❄️', '🌙', '✨', '🕯️'],
    accent: '#93c5fd',
    priority: 6,
    match: fixed(12, 21),
  }),
  T({
    id: 'christmas-eve',
    name: 'Christmas Eve',
    emoji: '🎄',
    description: 'Snowflakes and twinkling lights for Christmas Eve.',
    effect: 'fall',
    glyphs: ['❄️', '🎄', '⭐', '✨'],
    accent: '#16a34a',
    priority: 8,
    match: fixed(12, 24),
  }),
  T({
    id: 'christmas',
    name: 'Christmas',
    emoji: '🎄',
    description: 'Merry Christmas! Snow, stars, and a little magic.',
    effect: 'fall',
    glyphs: ['🎄', '🎁', '❄️', '⭐', '✨'],
    accent: '#16a34a',
    priority: 10,
    match: fixed(12, 25),
  }),
  T({
    id: 'boxing-day',
    name: 'Boxing Day',
    emoji: '🎁',
    description: 'One more day of gifts and gentle snow.',
    effect: 'twinkle',
    glyphs: ['🎁', '❄️', '✨'],
    accent: '#2563eb',
    priority: 6,
    match: fixed(12, 26),
  }),
  T({
    id: 'kwanzaa',
    name: 'Kwanzaa',
    emoji: '🕯️',
    description: 'Seven nights of candles and community, December 26 – January 1.',
    effect: 'twinkle',
    glyphs: ['🕯️', '❤️', '🖤', '💚'],
    accent: '#dc2626',
    priority: 4,
    match: span(12, 26, 1, 1),
  }),

  // ── Ambient seasonal backdrops (lowest priority) ──
  T({
    id: 'spring',
    name: 'Spring',
    emoji: '🌱',
    description: 'A soft petal drift for the spring season.',
    effect: 'fall',
    glyphs: ['🌸', '🌷', '🌱', '🦋'],
    accent: '#ec4899',
    priority: 0,
    match: span(3, 20, 5, 31),
  }),
  T({
    id: 'summer',
    name: 'Summer',
    emoji: '☀️',
    description: 'Sunshine and sparkles for the summer season.',
    effect: 'twinkle',
    glyphs: ['☀️', '🌻', '✨', '🍉'],
    accent: '#f59e0b',
    priority: 0,
    match: span(6, 1, 9, 21),
  }),
  T({
    id: 'autumn-ambient',
    name: 'Autumn',
    emoji: '🍂',
    description: 'A quiet drift of autumn leaves.',
    effect: 'fall',
    glyphs: ['🍂', '🍁', '🍃'],
    accent: '#d97706',
    priority: -1,
    match: span(9, 22, 12, 20),
  }),
]

function addPersonalBirthdayTheme() {
  const match = PERSONAL_BIRTHDAY_MONTH_DAY.trim().match(/^(\d{1,2})-(\d{1,2})$/)
  if (!match) return
  const month = Number(match[1])
  const day = Number(match[2])
  if (month < 1 || month > 12 || day < 1 || day > MONTH_DAYS[month - 1]) return
  if (SEASONAL_THEMES.some((theme) => theme.id === 'personal-birthday')) return
  SEASONAL_THEMES.push({
    id: 'personal-birthday',
    name: 'Birthday',
    emoji: '🎂',
    description: 'A tiny birthday banner and balloons.',
    effect: 'rise',
    glyphs: ['🎂', '🎈', '🎉', '✨', '🎁'],
    accent: '#f472b6',
    priority: 20,
    match: fixed(month, day),
  })
}
addPersonalBirthdayTheme()

export function getActiveTheme(date: Date = new Date()): SeasonalTheme | null {
  let best: SeasonalTheme | null = null
  for (const theme of SEASONAL_THEMES) {
    if (!theme.match(date)) continue
    if (!best || theme.priority > best.priority) best = theme
  }
  return best
}

/** All themes active on a date (highest priority first). */
export function getMatchingThemes(date: Date = new Date()): SeasonalTheme[] {
  return SEASONAL_THEMES.filter((theme) => theme.match(date)).sort(
    (a, b) => b.priority - a.priority,
  )
}

export function getThemeCalendar(year: number): { date: string; themes: SeasonalTheme[] }[] {
  const result: { date: string; themes: SeasonalTheme[] }[] = []
  const cursor = new Date(year, 0, 1)
  while (cursor.getFullYear() === year) {
    const active = getMatchingThemes(cursor)
    if (active.length > 0) result.push({ date: dateKey(cursor), themes: active })
    cursor.setDate(cursor.getDate() + 1)
  }
  return result
}
