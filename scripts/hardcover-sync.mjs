#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { loadDotEnv } from './lib/trakt-auth.mjs'
import {
  fetchHardcoverData,
  finalizeHardcoverSnapshot,
  getHardcoverCoverProxyUrl,
  getHardcoverPaths,
  HARDCOVER_USER_AGENT,
} from './lib/hardcover.mjs'

const args = new Set(process.argv.slice(2))
const refreshCovers = args.has('--refresh-covers')
const skipCovers = args.has('--skip-covers')
const dryRun = args.has('--dry-run')
const debugActivity = args.has('--debug-activity')

const COVER_WORKERS = 4
const COVER_TIMEOUT_MS = 30_000

function fail(message) {
  console.error(`\n✖ ${message}`)
  process.exit(1)
}

async function downloadCover(url, destPath) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), COVER_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      headers: {
        accept: 'image/webp,image/*;q=0.8',
        'user-agent': HARDCOVER_USER_AGENT,
      },
      signal: controller.signal,
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const contentType = res.headers.get('content-type') ?? ''
    const buffer = Buffer.from(await res.arrayBuffer())
    if (!contentType.startsWith('image/') || buffer.length < 500) {
      throw new Error(`unexpected response (${contentType || 'unknown type'}, ${buffer.length} bytes)`)
    }
    fs.mkdirSync(path.dirname(destPath), { recursive: true })
    fs.writeFileSync(destPath, buffer)
    return buffer.length
  } finally {
    clearTimeout(timer)
  }
}

async function syncCovers(books, paths) {
  const remoteById = new Map()
  for (const book of books) {
    if (book.coverRemote && !remoteById.has(book.id)) remoteById.set(book.id, book.coverRemote)
  }

  const queue = [...remoteById.entries()].map(([id, remote]) => ({
    id,
    remote,
    targets: [
      {
        label: 'thumb',
        dest: path.join(paths.coverDir, `${id}.webp`),
        url: getHardcoverCoverProxyUrl(remote, 200, 300),
      },
      {
        label: 'large',
        dest: path.join(paths.largeCoverDir, `${id}.webp`),
        url: getHardcoverCoverProxyUrl(remote, 420, 630),
      },
    ],
  }))

  let downloaded = 0
  let skipped = 0
  let failed = 0
  const failures = []

  const worker = async () => {
    while (queue.length > 0) {
      const job = queue.shift()
      if (!job) break
      for (const target of job.targets) {
        if (!refreshCovers && fs.existsSync(target.dest) && fs.statSync(target.dest).size > 0) {
          skipped += 1
          continue
        }
        try {
          await downloadCover(target.url, target.dest)
          downloaded += 1
        } catch (error) {
          failed += 1
          failures.push(`${job.id} ${target.label}: ${error?.message ?? error}`)
        }
      }
    }
  }

  await Promise.all(Array.from({ length: COVER_WORKERS }, () => worker()))
  return { totalBooks: remoteById.size, downloaded, skipped, failed, failures }
}

async function main() {
  loadDotEnv()
  const token = (process.env.HARDCOVER_API_TOKEN ?? '').trim()
  if (!token) {
    fail(
      'HARDCOVER_API_TOKEN is missing. Create a read-only token at https://hardcover.app/account/api and add HARDCOVER_API_TOKEN=... to .env.',
    )
  }

  const paths = getHardcoverPaths()
  console.log('[hardcover] fetching library, journals, and activities…')
  const data = await fetchHardcoverData({ token })

  for (const warning of data.warnings) {
    console.warn(`[hardcover] warning: ${warning}`)
  }
  console.log(
    `[hardcover] @${data.profile.username} (${data.profile.id}): ${data.stats.userBooks} library entries — ${data.stats.readBooks} read` +
      ` (${Object.entries(data.stats.statusCounts)
        .map(([status, count]) => `${status}: ${count}`)
        .join(', ')})`,
  )
  console.log(
    `[hardcover] activity source: ${data.activitySource} (${data.activity.length} items; raw journals ${data.stats.journalsRaw}, activities ${data.stats.activitiesRaw})`,
  )
  if (data.stats.journalEvents.length > 0) {
    console.log(`[hardcover] journal events seen: ${data.stats.journalEvents.join(', ')}`)
  }
  if (data.stats.activityEvents.length > 0) {
    console.log(`[hardcover] activity events seen: ${data.stats.activityEvents.join(', ')}`)
  }
  if (debugActivity) {
    console.log('[hardcover] debug activity sample:', JSON.stringify(data.activity.slice(0, 3), null, 2))
  }

  if (!skipCovers) {
    // Only download artwork for books the site actually renders: read books
    // plus any non-read books referenced by recent activity.
    const libraryById = new Map((data.allBooks ?? data.books).map((book) => [book.id, book]))
    const coverTargets = new Map()
    for (const book of data.books) coverTargets.set(book.id, book)
    for (const item of data.activity) {
      if (item.bookId && !coverTargets.has(item.bookId)) {
        const book = libraryById.get(item.bookId)
        if (book) coverTargets.set(book.id, book)
      }
    }
    const coverStats = await syncCovers([...coverTargets.values()], paths)
    console.log(
      `[hardcover] covers: ${coverStats.downloaded} downloaded, ${coverStats.skipped} up to date, ${coverStats.failed} failed (${coverStats.totalBooks} books with artwork)`,
    )
    for (const failure of coverStats.failures.slice(0, 10)) {
      console.warn(`[hardcover] cover failed: ${failure}`)
    }
    if (coverStats.failures.length > 10) {
      console.warn(`[hardcover] …and ${coverStats.failures.length - 10} more cover failures`)
    }

    // Remove previously mirrored covers that are no longer referenced (e.g.
    // books that disappeared from the read shelf or activity).
    let pruned = 0
    for (const dir of [paths.coverDir, paths.largeCoverDir]) {
      if (!fs.existsSync(dir)) continue
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith('.webp')) continue
        const id = file.slice(0, -'.webp'.length)
        if (coverTargets.has(id)) continue
        fs.rmSync(path.join(dir, file), { force: true })
        pruned += 1
      }
    }
    if (pruned > 0) console.log(`[hardcover] covers: pruned ${pruned} stale files`)
  } else {
    console.log('[hardcover] covers: skipped (--skip-covers)')
  }

  const snapshot = finalizeHardcoverSnapshot(
    {
      ...data,
      // Include every library entry (not just read books) when resolving cached covers
      books: data.books,
    },
    paths.root,
  )

  if (dryRun) {
    console.log(
      `[hardcover] dry run: would write ${path.relative(paths.root, paths.snapshot)} (${snapshot.books.length} books, ${snapshot.activity.length} activity items)`,
    )
    return
  }

  fs.mkdirSync(path.dirname(paths.snapshot), { recursive: true })
  fs.writeFileSync(paths.snapshot, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
  console.log(
    `[hardcover] wrote ${path.relative(paths.root, paths.snapshot).replaceAll('\\', '/')} (${snapshot.books.length} read books, ${snapshot.activity.length} activity items, captured ${snapshot.capturedAt})`,
  )
}

main().catch((error) => {
  fail(error?.stack ?? String(error))
})
