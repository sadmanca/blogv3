import type { APIRoute } from 'astro'
import { SITE } from '@/consts'
import { getFeedEntries, getSiteUrl } from '@/lib/feed'

export const prerender = true

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? getSiteUrl()
  const entries = await getFeedEntries(base)
  const siteHref = base.href.endsWith('/') ? base.href : `${base.href}/`
  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: SITE.title,
    home_page_url: siteHref,
    feed_url: new URL('/feed.json', base).href,
    description: SITE.description,
    language: SITE.locale,
    icon: new URL('/android-chrome-512x512.png', base).href,
    favicon: new URL('/favicon-32x32.png', base).href,
    authors: [
      {
        name: 'Sadman Hossain',
        url: new URL('/about/', base).href,
      },
    ],
    items: entries.map((entry) => ({
      id: entry.url,
      url: entry.url,
      title: entry.title,
      summary: entry.description,
      content_html: entry.html,
      content_text: entry.text,
      image: entry.ogImage,
      banner_image: entry.ogImage,
      date_published: entry.date.toISOString(),
      language: SITE.locale,
      tags: entry.tags,
      authors: [{ name: 'Sadman Hossain', url: new URL('/about/', base).href }],
    })),
  }

  return new Response(JSON.stringify(feed, null, 2), {
    headers: {
      'Content-Type': 'application/feed+json; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  })
}
