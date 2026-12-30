import type { APIRoute } from 'astro'
import {
  buildGuestbookRssXml,
  listAllEntries,
  type GuestbookEnv,
} from '@/lib/guestbook-server'

export const prerender = false

export const GET: APIRoute = async ({ request }) => {
  const { env } = await import('cloudflare:workers')
  const runtimeEnv = env as unknown as GuestbookEnv
  const kv = runtimeEnv.GUESTBOOK_KV
  if (!kv) {
    return new Response('Guestbook feed is unavailable.', { status: 503 })
  }
  try {
    const entries = await listAllEntries(kv)
    const origin = new URL(request.url).origin
    const xml = buildGuestbookRssXml(entries, origin)
    return new Response(xml, {
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    })
  } catch (error) {
    console.error('[guestbook] failed to build RSS feed', error)
    return new Response('Error generating guestbook feed', { status: 500 })
  }
}
