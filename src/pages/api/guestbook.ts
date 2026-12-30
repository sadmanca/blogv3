import type { APIRoute } from 'astro'
import {
  applyRateLimit,
  computeGuestbookStats,
  createGuestbookEntry,
  getClientIp,
  getPublicPayload,
  listAllEntries,
  rememberGuestbookEntry,
  toPublicEntry,
  validateGuestbookSubmission,
  type GuestbookEnv,
} from '@/lib/guestbook-server'

export const prerender = false

async function getRuntimeEnv(): Promise<GuestbookEnv> {
  const { env } = await import('cloudflare:workers')
  return env as unknown as GuestbookEnv
}

function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  })
}

function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    const originUrl = new URL(origin)
    const requestUrl = new URL(request.url)
    const isLocal = originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1'
    return originUrl.host === requestUrl.host || isLocal
  } catch {
    return false
  }
}

export const GET: APIRoute = async () => {
  const env = await getRuntimeEnv()
  const kv = env.GUESTBOOK_KV
  if (!kv) {
    return json({ error: 'Guestbook storage is not configured.' }, 503)
  }
  try {
    const payload = await getPublicPayload(kv)
    return json(payload, 200)
  } catch (error) {
    console.error('[guestbook] failed to load entries', error)
    return json({ error: 'Could not load the guestbook right now.' }, 500)
  }
}

export const POST: APIRoute = async ({ request }) => {
  if (!isAllowedOrigin(request)) return json({ error: 'Forbidden origin.' }, 403)

  const length = Number(request.headers.get('content-length') || 0)
  if (length > 8_000) return json({ error: 'Request is too large.' }, 413)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400)
  }

  const validation = validateGuestbookSubmission(body)
  if (!validation.ok) return json({ error: validation.error }, 400)

  const env = await getRuntimeEnv()
  const kv = env.GUESTBOOK_KV
  if (!kv) {
    return json({ error: 'Guestbook storage is not configured.' }, 503)
  }

  const ip = getClientIp(request)
  const rate = await applyRateLimit(env, `guestbook:sign:${ip}`)
  if (!rate.allowed) {
    return json(
      { error: 'Passport control is busy — please wait a minute before stamping again.' },
      429,
      { 'Retry-After': '60' },
    )
  }

  try {
    const entry = await createGuestbookEntry(kv, validation.value)
    const listed = await listAllEntries(kv)
    // KV list results can lag a fresh put; make sure the signer's new entry is
    // merged into the response stats and this isolate's short-lived cache.
    rememberGuestbookEntry(entry)
    const merged = listed.some((item) => item.id === entry.id) ? listed : [entry, ...listed]
    return json(
      {
        entry: toPublicEntry(entry),
        stats: computeGuestbookStats(merged),
      },
      201,
    )
  } catch (error) {
    console.error('[guestbook] failed to create entry', error)
    return json({ error: 'Could not stamp your passport right now. Please try again.' }, 500)
  }
}

export const ALL: APIRoute = async ({ request }) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 })
  return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' })
}
