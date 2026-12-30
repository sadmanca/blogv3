import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import mdxRenderer from '@astrojs/mdx/server.js'
import reactRenderer from '@astrojs/react/server.js'
import { render } from 'astro:content'
import { SITE } from '@/consts'
import { getAllPosts } from '@/lib/data-utils'
import { getOgImagePath } from '@/lib/og'

export interface FeedEntry {
  id: string
  title: string
  description: string
  date: Date
  url: string
  ogImage: string
  tags: string[]
  html: string
  text: string
}

type GlobalFeedCache = {
  __sadmanFeedHtmlCache?: Map<string, Promise<string>>
}

let containerPromise: Promise<AstroContainer> | null = null

async function getContainer() {
  if (!containerPromise) {
    containerPromise = AstroContainer.create()
      .then((container) => {
        // MDX posts render through the JSX/MDX server renderer; React
        // components inside MDX (if any) render through the React renderer.
        container.addServerRenderer({ renderer: mdxRenderer })
        container.addServerRenderer({ renderer: reactRenderer })
        return container
      })
      .catch((error) => {
        containerPromise = null
        throw error
      })
  }
  return containerPromise
}

export function absolutizeHtml(html: string, origin: string): string {
  return html
    .replace(/(\s(?:href|src|poster|action)=")\/(?!\/)/g, `$1${origin}/`)
    .replace(/\ssrcset="([^"]*)"/g, (_match, value: string) => {
      const rewritten = value
        .split(',')
        .map((candidate) => {
          const trimmed = candidate.trim()
          if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
            return `${origin}${trimmed}`
          }
          return trimmed
        })
        .join(', ')
      return ` srcset="${rewritten}"`
    })
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|pre|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim()
}

async function renderPostHtml(post: Awaited<ReturnType<typeof getAllPosts>>[number]): Promise<string> {
  const globalCache = globalThis as GlobalFeedCache
  const cache = (globalCache.__sadmanFeedHtmlCache ??= new Map())
  const existing = cache.get(post.id)
  if (existing) return existing

  const promise = (async () => {
    const { Content } = await render(post)
    const container = await getContainer()
    return container.renderToString(Content)
  })().catch((error) => {
    cache.delete(post.id)
    throw error
  })
  cache.set(post.id, promise)
  return promise
}

export async function getFeedEntries(site: URL): Promise<FeedEntry[]> {
  const posts = await getAllPosts()
  const origin = site.origin
  const entries: FeedEntry[] = []

  for (const post of posts) {
    let html = ''
    try {
      const rendered = await renderPostHtml(post)
      html = absolutizeHtml(rendered, origin)
    } catch (error) {
      console.warn(`[feed] could not render full content for ${post.id}:`, error)
      html = `<p>${escapeHtml(post.data.description)}</p>`
    }
    const url = new URL(`/blog/${post.id}/`, site).href
    entries.push({
      id: url,
      title: post.data.title,
      description: post.data.description,
      date: post.data.date,
      url,
      ogImage: new URL(getOgImagePath(post.id), site).href,
      tags: post.data.tags ?? [],
      html,
      text: htmlToText(html),
    })
  }

  return entries
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function getSiteUrl(): URL {
  return new URL(SITE.href.endsWith('/') ? SITE.href : `${SITE.href}/`)
}
