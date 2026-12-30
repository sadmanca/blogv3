export const HARDCOVER_ENDPOINT: string
export const HARDCOVER_USER_AGENT: string
export const HARDCOVER_COVER_PROXY: string

export interface HardcoverProfile {
  id: number
  username: string
  name: string | null
  profileUrl: string
}

export interface HardcoverBook {
  id: string
  hardcoverId: number
  userBookId: number
  title: string
  author: string
  slug: string
  hardcoverUrl: string
  rating: number
  readDate: string | null
  dateAdded: string | null
  readCount: number
  review: string | null
  pages: number | null
  cover: string | null
  coverLarge: string | null
}

export interface HardcoverActivityItem {
  id: string
  type: string
  date: string
  bookId: string
  bookTitle: string
  bookSlug: string
  bookUrl: string
  bookAuthor: string
  bookCover: string | null
  rating: number | null
  review: string | null
  progress: number | null
  entry: string | null
}

export interface HardcoverSnapshot {
  capturedAt: string
  profile: HardcoverProfile
  activitySource: string
  books: HardcoverBook[]
  activity: HardcoverActivityItem[]
}

export interface HardcoverStats {
  userBooks: number
  readBooks: number
  statusCounts: Record<string, number>
  journalsRaw: number
  journalsPages: number
  journalsNormalized: number
  activitiesRaw: number
  activitiesNormalized: number
  journalEvents: string[]
  activityEvents: string[]
}

export interface HardcoverRawData {
  profile: HardcoverProfile
  books: Array<Record<string, unknown>>
  allBooks?: Array<Record<string, unknown>>
  activity: Array<Record<string, unknown>>
  activitySource: string
  stats: HardcoverStats
  warnings: string[]
}

export interface HardcoverPaths {
  root: string
  snapshot: string
  coverDir: string
  largeCoverDir: string
}

export function getHardcoverPaths(root?: string): HardcoverPaths
export function getHardcoverCoverProxyUrl(remoteUrl: string, width: number, height: number): string
export function getPublicCoverPath(bookId: string, root?: string, large?: boolean): string | null
export function hardcoverQuery(
  token: string,
  query: string,
  variables?: Record<string, unknown>,
  options?: {
    fetchImpl?: typeof fetch
    endpoint?: string
    maxAttempts?: number
    timeoutMs?: number
  },
): Promise<Record<string, any>>
export function mapJournalEvent(event: unknown): string | null
export function fetchHardcoverData(options?: {
  token?: string
  fetchImpl?: typeof fetch
  endpoint?: string
}): Promise<HardcoverRawData>
export function finalizeHardcoverSnapshot(
  data: HardcoverRawData,
  root?: string,
): HardcoverSnapshot
export function readHardcoverSnapshot(root?: string): HardcoverSnapshot
export function getLiveHardcoverSnapshot(options?: {
  token?: string
  root?: string
  fetchImpl?: typeof fetch
  endpoint?: string
}): Promise<HardcoverSnapshot>
export function resetHardcoverCache(): void
export function normalizeTitleForMatch(title: string): string
export function titleBaseForMatch(title: string): { normalized: string; base: string }
export function titlesMatch(filterTitle: string, bookTitle: string): boolean
