import type { APIRoute } from 'astro'
import {
  applyRateLimit,
  getClientIp,
  reactToEntry,
  type GuestbookEnv,
} from '@/lib/guestbook-server'
import { STICKER_IDS, type StickerId } from '@/lib/guestbook-shared'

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

export const POST: APIRoute = async ({ request }) => {
  if (!isAllowedOrigin(request)) return json({ error: 'Forbidden origin.' }, 403)
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400)
  }
  const data = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const id = typeof data.id === 'string' ? data.id.trim() : ''
  const sticker = typeof data.sticker === 'string' ? data.sticker.trim() : ''
  if (!/^[a-z0-9]{4,24}$/.test(id)) return json({ error: 'Invalid entry.' }, 400)
  if (!STICKER_IDS.has(sticker)) return json({ error: 'Invalid sticker.' }, 400)

  const env = await getRuntimeEnv()
  const kv = env.GUESTBOOK_KV
  if (!kv) return json({ error: 'Guestbook storage is not configured.' }, 503)

  const ip = getClientIp(request)
  const rate = await applyRateLimit(env, `guestbook:react:${ip}`)
  if (!rate.allowed) {
    return json({ error: 'Slow down a little — try adding stickers again in a minute.' }, 429, {
      'Retry-After': '60',
    })
  }

  try {
    const entry = await reactToEntry(kv, id, sticker as StickerId)
    if (!entry) return json({ error: 'That passport page could not be found.' }, 404)
    return json({ id: entry.id, reactions: entry.reactions })
  } catch (error) {
    console.error('[guestbook] failed to add reaction', error)
    return json({ error: 'Could not add that sticker right now.' }, 500)
  }
}

export const ALL: APIRoute = async ({ request }) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 })
  return json({ error: 'Method not allowed.' }, 405, { Allow: 'POST' })
}
