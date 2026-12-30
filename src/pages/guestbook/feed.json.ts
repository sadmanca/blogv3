import type { APIRoute } from 'astro'
import {
  buildGuestbookJsonFeed,
  listAllEntries,
  type GuestbookEnv,
} from '@/lib/guestbook-server'

export const prerender = false

export const GET: APIRoute = async ({ request }) => {
  const { env } = await import('cloudflare:workers')
  const runtimeEnv = env as unknown as GuestbookEnv
  const kv = runtimeEnv.GUESTBOOK_KV
  if (!kv) {
    return new Response(JSON.stringify({ error: 'Guestbook feed is unavailable.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })
  }
  try {
    const entries = await listAllEntries(kv)
    const origin = new URL(request.url).origin
    const feed = buildGuestbookJsonFeed(entries, origin)
    return new Response(JSON.stringify(feed, null, 2), {
      headers: {
        'Content-Type': 'application/feed+json; charset=utf-8',
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    })
  } catch (error) {
    console.error('[guestbook] failed to build JSON feed', error)
    return new Response('Error generating guestbook feed', { status: 500 })
  }
}
