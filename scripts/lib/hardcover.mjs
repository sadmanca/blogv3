import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const HARDCOVER_ENDPOINT = 'https://api.hardcover.app/v1/graphql'
export const HARDCOVER_USER_AGENT = 'blogv3/1.0.0 (+https://sadman.ca)'
export const HARDCOVER_COVER_PROXY = 'https://production-img.hardcover.app/enlarge'

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

const ME_QUERY = `
  query HardcoverMe {
    me {
      id
      username
      name
    }
  }
`

const USER_BOOKS_QUERY = `
  query HardcoverUserBooks($userId: Int!, $limit: Int!, $offset: Int!) {
    user_books(
      where: { user_id: { _eq: $userId } }
      order_by: { date_added: desc }
      limit: $limit
      offset: $offset
    ) {
      id
      book_id
      status_id
      rating
      review
      review_raw
      has_review
      reviewed_at
      first_read_date
      last_read_date
      date_added
      read_count
      updated_at
    }
  }
`

const BOOKS_QUERY = `
  query HardcoverBooks($ids: [Int!]!) {
    books(where: { id: { _in: $ids } }, limit: 1000) {
      id
      title
      slug
      pages
      image {
        url
      }
      contributions {
        contribution
        author {
          name
        }
      }
    }
  }
`

const JOURNALS_QUERY = `
  query HardcoverJournals($userId: Int!, $limit: Int!, $offset: Int!) {
    reading_journals(
      where: { user_id: { _eq: $userId } }
      order_by: { action_at: desc }
      limit: $limit
      offset: $offset
    ) {
      id
      event
      entry
      journal_date
      action_at
      created_at
      metadata
      book_id
    }
  }
`

const ACTIVITIES_QUERY = `
  query HardcoverActivities($userId: Int!, $limit: Int!) {
    activities(
      where: { user_id: { _eq: $userId } }
      order_by: { created_at: desc }
      limit: $limit
    ) {
      id
      event
      data
      book_id
      created_at
    }
  }
`

const STATUS = {
  1: 'want',
  2: 'reading',
  3: 'read',
  4: 'paused',
  5: 'dnf',
  6: 'ignored',
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function getHardcoverPaths(root = PROJECT_ROOT) {
  return {
    root,
    snapshot: path.join(root, 'src', 'data', 'hardcover-snapshot.json'),
    coverDir: path.join(root, 'public', 'hardcover-covers'),
    largeCoverDir: path.join(root, 'public', 'hardcover-covers-large'),
  }
}

export function getHardcoverCoverProxyUrl(remoteUrl, width, height) {
  return `${HARDCOVER_COVER_PROXY}?height=${height}&type=webp&url=${encodeURIComponent(remoteUrl)}&width=${width}`
}

export function getPublicCoverPath(bookId, root = PROJECT_ROOT, large = false) {
  const dir = large ? 'hardcover-covers-large' : 'hardcover-covers'
  const abs = path.join(root, 'public', dir, `${bookId}.webp`)
  try {
    if (fs.existsSync(abs) && fs.statSync(abs).size > 0) {
      return `/${dir}/${bookId}.webp`
    }
  } catch {
    // ignore and fall back to the remote URL
  }
  return null
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function toRating(value) {
  const num = toNumber(value)
  if (num === null) return null
  return Math.max(0, Math.min(5, Math.round(num * 100) / 100))
}

function parseMaybeJson(value) {
  if (value === null || value === undefined) return null
  if (typeof value === 'object') return value
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return null
  try {
    return JSON.parse(trimmed)
  } catch {
    return null
  }
}

function normalizeIsoDate(value) {
  if (!value) return null
  const raw = String(value)
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T12:00:00.000Z`
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function stripHtml(value) {
  if (typeof value !== 'string') return null
  const text = value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text || null
}

function dateOnly(value) {
  if (!value) return null
  const raw = String(value)
  const match = raw.match(/^\d{4}-\d{2}-\d{2}/)
  if (match) return match[0]
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}

function authorNames(book) {
  const contributions = Array.isArray(book?.contributions) ? book.contributions : []
  const authors = contributions.filter((entry) => {
    if (!entry || typeof entry !== 'object') return false
    const role = entry.contribution ?? entry.contributorRoleName ?? ''
    return typeof role === 'string' && role.toLowerCase() === 'author'
  })
  const source = authors.length > 0 ? authors : contributions
  const names = []
  for (const entry of source) {
    const name = entry?.author?.name
    if (typeof name === 'string') {
      const trimmed = name.trim()
      if (trimmed && !names.includes(trimmed)) names.push(trimmed)
    }
  }
  return names.join(', ')
}

function hardcoverBookUrl(bookId, slug) {
  if (slug) return `https://hardcover.app/books/${slug}`
  return `https://hardcover.app/id/books/${bookId}`
}

/**
 * Make a rate-limited, timeout-aware GraphQL request to Hardcover.
 * Tokens come from https://hardcover.app/account/api.
 */
export async function hardcoverQuery(token, query, variables = {}, options = {}) {
  if (!token) throw new Error('HARDCOVER_API_TOKEN is missing')

  const fetchImpl = options.fetchImpl ?? fetch
  const endpoint = options.endpoint ?? HARDCOVER_ENDPOINT
  const maxAttempts = options.maxAttempts ?? 4
  const timeoutMs = options.timeoutMs ?? 30_000
  let lastError = null

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res
    let text = ''
    try {
      res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'user-agent': HARDCOVER_USER_AGENT,
        },
        body: JSON.stringify({ query, variables }),
        signal: controller.signal,
      })
      text = await res.text()
    } catch (error) {
      lastError = new Error(`Hardcover request failed: ${error?.message ?? error}`)
      if (attempt < maxAttempts) {
        await sleep(500 * 2 ** attempt)
        continue
      }
      throw lastError
    } finally {
      clearTimeout(timer)
    }

    let payload = null
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }

    if (res.ok) {
      if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
        const details = payload.errors
          .map((entry) => entry?.message ?? JSON.stringify(entry))
          .join('; ')
        throw new Error(`Hardcover GraphQL error: ${details}`)
      }
      if (payload?.error) {
        throw new Error(
          `Hardcover API error: ${payload.error}${payload.error_description ? ` — ${payload.error_description}` : ''}`,
        )
      }
      return payload?.data ?? {}
    }

    const details =
      payload?.error_description ||
      payload?.error ||
      payload?.errors?.[0]?.message ||
      text.slice(0, 200)

    lastError = new Error(`Hardcover API ${res.status}: ${details || res.statusText}`)
    const retryable = res.status === 429 || res.status >= 500
    if (!retryable || attempt >= maxAttempts) throw lastError

    const retryAfter = Number(res.headers?.get?.('retry-after'))
    const waitMs =
      Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter, 15) * 1000
        : 1000 * 2 ** (attempt - 1)
    await sleep(waitMs)
  }

  throw lastError ?? new Error('Hardcover request failed')
}

export function mapJournalEvent(event) {
  if (!event) return null
  const raw = String(event).toLowerCase()
  const direct = {
    status_read: 'finished',
    user_book_read_finished: 'finished',
    status_currently_reading: 'started',
    user_book_read_started: 'started',
    status_want_to_read: 'want',
    status_paused: 'paused',
    status_did_not_finish: 'dnf',
    rated: 'rated',
    reviewed: 'reviewed',
    progress_updated: 'progress',
    note: 'note',
    quote: 'quote',
  }
  if (direct[raw]) return direct[raw]
  if (raw.includes('currently_reading') || raw.includes('started')) return 'started'
  if (raw.includes('finished')) return 'finished'
  if (raw.includes('want')) return 'want'
  if (raw.includes('paused')) return 'paused'
  if (raw.includes('did_not_finish') || raw.includes('dnf')) return 'dnf'
  if (raw.includes('status_read') || raw === 'read') return 'finished'
  if (raw.includes('rate')) return 'rated'
  if (raw.includes('review')) return 'reviewed'
  if (raw.includes('progress')) return 'progress'
  if (raw.includes('quote')) return 'quote'
  if (raw.includes('note')) return 'note'
  return null
}

function normalizeUserBook(userBook, book) {
  if (!userBook || userBook.book_id === null || userBook.book_id === undefined) return null
  const bookId = Number(userBook.book_id)
  if (!Number.isFinite(bookId)) return null
  const slug = typeof book?.slug === 'string' ? book.slug.trim() : ''
  const rating = toRating(userBook.rating)
  const reviewRaw = typeof userBook.review_raw === 'string' ? userBook.review_raw.trim() : ''
  const reviewText = typeof userBook.review === 'string' ? userBook.review.trim() : ''
  const readDate = dateOnly(userBook.last_read_date ?? userBook.first_read_date ?? null)

  return {
    id: String(bookId),
    hardcoverId: bookId,
    userBookId: Number(userBook.id) || 0,
    statusId: Number(userBook.status_id) || 0,
    title: (typeof book?.title === 'string' && book.title.trim()) || 'Untitled',
    author: authorNames(book),
    slug,
    hardcoverUrl: hardcoverBookUrl(bookId, slug),
    rating: rating ?? 0,
    readDate,
    dateAdded: dateOnly(userBook.date_added),
    readCount: Math.max(0, Number(userBook.read_count) || 0),
    review: reviewRaw || reviewText || null,
    pages: toNumber(book?.pages),
    coverRemote: book?.image?.url ?? null,
  }
}

function finalizeBook(book, root) {
  const cover = getPublicCoverPath(book.id, root, false) ?? book.coverRemote ?? null
  const coverLarge = getPublicCoverPath(book.id, root, true) ?? book.coverRemote ?? null
  return {
    id: book.id,
    hardcoverId: book.hardcoverId,
    userBookId: book.userBookId,
    title: book.title,
    author: book.author,
    slug: book.slug,
    hardcoverUrl: book.hardcoverUrl,
    rating: book.rating,
    readDate: book.readDate,
    dateAdded: book.dateAdded,
    readCount: book.readCount,
    review: book.review,
    pages: book.pages,
    cover,
    coverLarge,
  }
}

function makeActivityItem(book, fields) {
  return {
    id: fields.id,
    type: fields.type,
    date: fields.date,
    bookId: book.id,
    bookTitle: book.title,
    bookSlug: book.slug,
    bookUrl: book.hardcoverUrl,
    bookAuthor: book.author,
    bookCover: book.coverRemote ?? null,
    rating: fields.rating ?? null,
    review: fields.review ?? null,
    progress: fields.progress ?? null,
    entry: fields.entry ?? null,
  }
}

function normalizeJournal(journal, booksById) {
  if (!journal) return null
  const type = mapJournalEvent(journal.event)
  if (!type) return null

  // "Want to read" entries are mostly importer noise and aren't reading
  // activity worth showing.
  if (type === 'want') return null

  const book = booksById.get(String(journal.book_id))
  if (!book) return null
  const meta = parseMaybeJson(journal.metadata) ?? {}
  const userBook = meta.userBook ?? meta.user_book ?? meta.userbook ?? {}

  const progress = toNumber(
    meta.progress ?? meta.percent ?? meta.progress_percent ?? meta.percentage ?? meta.progressPercentage,
  )
  // A 100% progress ping fires right before the finish event; skip it so the
  // feed doesn't show the same book twice in a row.
  if (type === 'progress' && progress !== null && progress >= 100) return null

  let rating = toRating(meta.rating ?? meta.user_rating ?? userBook.rating)
  if (rating === null && type === 'finished' && book.rating > 0) rating = book.rating

  let review = meta.review ?? meta.review_raw ?? userBook.review ?? null
  if (typeof review !== 'string' || !review.trim()) {
    review = type === 'reviewed' ? journal.entry ?? null : null
  }
  review = stripHtml(review)
  const entry = stripHtml(journal.entry)

  // Imported Goodreads history stores the import time in action_at; the real
  // event date lives in metadata (finished_at/started_at) or created_at.
  let dateSource
  if (type === 'finished') {
    dateSource = meta.finished_at ?? journal.created_at ?? journal.journal_date ?? journal.action_at
  } else if (type === 'started') {
    dateSource = meta.started_at ?? journal.created_at ?? journal.journal_date ?? journal.action_at
  } else {
    dateSource = journal.journal_date ?? journal.created_at ?? journal.action_at
  }
  const date = normalizeIsoDate(dateSource)
  if (!date) return null

  return makeActivityItem(book, {
    id: `journal-${journal.id}`,
    type,
    date,
    rating,
    review,
    progress,
    entry,
  })
}

function normalizeActivity(activity, booksById) {
  if (!activity || activity.event !== 'UserBookActivity') return null
  const book = booksById.get(String(activity.book_id))
  if (!book) return null
  const data = parseMaybeJson(activity.data) ?? {}
  const userBook = data.userBook ?? data.user_book ?? data.userbook ?? {}
  const statusId = toNumber(userBook.statusId ?? userBook.status_id)
  const rating = toRating(userBook.rating)
  const rawReview = userBook.review
  const review = stripHtml(rawReview)
  const date = normalizeIsoDate(activity.created_at)
  if (!date) return null

  let type = null
  if (review) type = 'reviewed'
  else if (rating !== null) type = 'rated'
  else if (statusId === 3) type = 'finished'
  else if (statusId === 2) type = 'started'
  else if (statusId === 1) type = 'want'
  else if (statusId === 4) type = 'paused'
  else if (statusId === 5) type = 'dnf'
  if (!type) return null

  return makeActivityItem(book, {
    id: `activity-${activity.id}`,
    type,
    date,
    rating,
    review,
    progress: toNumber(data.progress),
    entry: null,
  })
}

function dedupeActivity(items) {
  const seen = new Set()
  const result = []
  for (const item of items) {
    const key = `${item.type}:${item.bookId}:${item.date.slice(0, 10)}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(item)
  }
  return result
}

function cleanActivity(items) {
  const deduped = dedupeActivity(items)
  const finishedKeys = new Set(
    deduped
      .filter((item) => item.type === 'finished')
      .map((item) => `${item.bookId}:${item.date.slice(0, 10)}`),
  )
  // Finished items already carry the book's rating, so a separate "rated"
  // entry on the same day (common in the Goodreads import) is redundant.
  return deduped.filter(
    (item) =>
      !(item.type === 'rated' && finishedKeys.has(`${item.bookId}:${item.date.slice(0, 10)}`)),
  )
}

function bookFallbackActivity(readBooks) {
  return readBooks
    .filter((book) => book.readDate)
    .map((book) =>
      makeActivityItem(book, {
        id: `book-${book.id}`,
        type: 'finished',
        date: `${book.readDate}T12:00:00.000Z`,
        rating: book.rating > 0 ? book.rating : null,
        review: book.review,
        progress: null,
        entry: null,
      }),
    )
}

function finalizeActivity(item, root) {
  return {
    ...item,
    bookCover: getPublicCoverPath(item.bookId, root, false) ?? item.bookCover ?? null,
  }
}

/**
 * Fetch the authenticated user's Hardcover library, reading journals, and
 * activities, and normalize them into the shape used by the site.
 */
export async function fetchHardcoverData(options = {}) {
  const token = options.token
  if (!token) throw new Error('HARDCOVER_API_TOKEN is missing')
  const queryOptions = { fetchImpl: options.fetchImpl, endpoint: options.endpoint }

  const meData = await hardcoverQuery(token, ME_QUERY, {}, queryOptions)
  const me = Array.isArray(meData?.me) ? meData.me[0] : meData?.me
  if (!me?.id) throw new Error('Hardcover API returned no current user for this token')

  const profile = {
    id: Number(me.id),
    username: typeof me.username === 'string' ? me.username : '',
    name: typeof me.name === 'string' && me.name.trim() ? me.name.trim() : null,
    profileUrl:
      typeof me.username === 'string' && me.username
        ? `https://hardcover.app/@${me.username}`
        : 'https://hardcover.app',
  }

  const rawUserBooks = []
  const PAGE_SIZE = 500
  for (let offset = 0; offset < 20_000; offset += PAGE_SIZE) {
    const data = await hardcoverQuery(
      token,
      USER_BOOKS_QUERY,
      { userId: profile.id, limit: PAGE_SIZE, offset },
      queryOptions,
    )
    const rows = Array.isArray(data?.user_books) ? data.user_books : []
    rawUserBooks.push(...rows)
    if (rows.length < PAGE_SIZE) break
  }

  const bookIds = [
    ...new Set(
      rawUserBooks
        .map((entry) => Number(entry?.book_id))
        .filter((id) => Number.isFinite(id)),
    ),
  ]

  const bookRows = []
  for (let i = 0; i < bookIds.length; i += 500) {
    const ids = bookIds.slice(i, i + 500)
    const data = await hardcoverQuery(token, BOOKS_QUERY, { ids }, queryOptions)
    if (Array.isArray(data?.books)) bookRows.push(...data.books)
  }
  const booksById = new Map(bookRows.map((book) => [Number(book.id), book]))

  const allBooks = rawUserBooks
    .map((entry) => normalizeUserBook(entry, booksById.get(Number(entry?.book_id))))
    .filter(Boolean)
  const booksByBookId = new Map(allBooks.map((book) => [book.id, book]))
  const statusCounts = {}
  for (const book of allBooks) {
    const label = STATUS[book.statusId] ?? `status-${book.statusId}`
    statusCounts[label] = (statusCounts[label] ?? 0) + 1
  }

  const readBooks = allBooks
    .filter((book) => book.statusId === 3)
    .sort((a, b) => {
      if (a.readDate && b.readDate) {
        const diff = b.readDate.localeCompare(a.readDate)
        if (diff !== 0) return diff
      } else if (a.readDate) return -1
      else if (b.readDate) return 1
      return a.title.localeCompare(b.title)
    })

  const warnings = []
  let rawJournals = []
  let rawActivities = []
  let journalsFetched = 0
  let journalsPages = 0
  const journalItems = []

  // reading_journals also carries non-reading events (prompts, lists), so page
  // through until we have enough readable items (or run out of history).
  try {
    const PAGE_SIZE = 100
    const MAX_PAGES = 6
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const journalData = await hardcoverQuery(
        token,
        JOURNALS_QUERY,
        { userId: profile.id, limit: PAGE_SIZE, offset: page * PAGE_SIZE },
        queryOptions,
      )
      const rows = Array.isArray(journalData?.reading_journals) ? journalData.reading_journals : []
      journalsPages += 1
      journalsFetched += rows.length
      rawJournals.push(...rows)
      for (const entry of rows) {
        const item = normalizeJournal(entry, booksByBookId)
        if (item) journalItems.push(item)
      }
      if (rows.length < PAGE_SIZE) break
      if (cleanActivity(journalItems).length >= 40) break
    }
  } catch (error) {
    warnings.push(`reading_journals unavailable: ${error?.message ?? error}`)
  }

  let activityItems = []
  if (journalItems.length === 0) {
    try {
      const activityData = await hardcoverQuery(
        token,
        ACTIVITIES_QUERY,
        { userId: profile.id, limit: 60 },
        queryOptions,
      )
      rawActivities = Array.isArray(activityData?.activities) ? activityData.activities : []
      activityItems = rawActivities.map((entry) => normalizeActivity(entry, booksByBookId)).filter(Boolean)
    } catch (error) {
      warnings.push(`activities unavailable: ${error?.message ?? error}`)
    }
  }

  let activity = []
  let activitySource = 'none'
  if (journalItems.length > 0) {
    activity = cleanActivity(journalItems)
    activitySource = 'journals'
  } else if (activityItems.length > 0) {
    activity = cleanActivity(activityItems)
    activitySource = 'activities'
  } else {
    activity = cleanActivity(bookFallbackActivity(readBooks))
    activitySource = 'books'
  }
  activity = activity.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40)

  return {
    profile,
    books: readBooks,
    allBooks,
    activity,
    activitySource,
    stats: {
      userBooks: allBooks.length,
      readBooks: readBooks.length,
      statusCounts,
      journalsRaw: journalsFetched,
      journalsPages,
      journalsNormalized: journalItems.length,
      activitiesRaw: rawActivities.length,
      activitiesNormalized: activityItems.length,
      journalEvents: [...new Set(rawJournals.map((entry) => entry?.event).filter(Boolean))],
      activityEvents: [...new Set(rawActivities.map((entry) => entry?.event).filter(Boolean))],
    },
    warnings,
  }
}

/** Turn fetched data into the committed/collection shape, resolving local mirrored covers. */
export function finalizeHardcoverSnapshot(data, root = PROJECT_ROOT) {
  return {
    capturedAt: new Date().toISOString(),
    profile: data.profile,
    activitySource: data.activitySource,
    books: data.books.map((book) => finalizeBook(book, root)),
    activity: data.activity.map((item) => finalizeActivity(item, root)),
  }
}

export function readHardcoverSnapshot(root = PROJECT_ROOT) {
  const { snapshot } = getHardcoverPaths(root)
  if (!fs.existsSync(snapshot)) {
    throw new Error(
      `Hardcover snapshot not found at ${path.relative(root, snapshot)}. Run \`bun run hardcover:sync\` first.`,
    )
  }
  return JSON.parse(fs.readFileSync(snapshot, 'utf8'))
}

let liveCache = null

/** Cached live fetch for a single build/check process. Falls back via the caller. */
export async function getLiveHardcoverSnapshot({ token, root = PROJECT_ROOT, fetchImpl, endpoint } = {}) {
  if (!token) throw new Error('HARDCOVER_API_TOKEN is not set')
  const cacheKey = `${root}::${token}`
  if (!liveCache || liveCache.key !== cacheKey) {
    const promise = fetchHardcoverData({ token, fetchImpl, endpoint }).then((data) =>
      finalizeHardcoverSnapshot(data, root),
    )
    liveCache = { key: cacheKey, promise }
    promise.catch(() => {
      if (liveCache?.key === cacheKey) liveCache = null
    })
  }
  return liveCache.promise
}

export function resetHardcoverCache() {
  liveCache = null
}

/** Shared title normalization for matching post filterTitles against Hardcover titles. */
export function normalizeTitleForMatch(title) {
  return String(title ?? '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function titleBaseForMatch(title) {
  const normalized = normalizeTitleForMatch(title)
  const colon = String(title ?? '')
    .toLowerCase()
    .split(':')[0]
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  const base = colon || normalized
  return { normalized, base }
}

/**
 * Compare a post's `filterTitles` entry with a Hardcover book title. Handles
 * Goodreads-style series suffixes ("(Silo, #1)"), subtitles after a colon, and
 * omnibus/volume wording ("Wool" vs "Wool Omnibus").
 */
export function titlesMatch(filterTitle, bookTitle) {
  const filter = titleBaseForMatch(filterTitle)
  const book = titleBaseForMatch(bookTitle)
  if (!filter.normalized || !book.normalized) return false
  if (filter.normalized === book.normalized) return true
  if (filter.base === book.base) return true
  const shorter = filter.base.length <= book.base.length ? filter.base : book.base
  const longer = filter.base.length <= book.base.length ? book.base : filter.base
  return shorter.length >= 4 && (longer === shorter || longer.startsWith(`${shorter} `))
}
