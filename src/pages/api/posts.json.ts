import type { APIRoute } from 'astro'
import { SITE } from '@/consts'
import { getAllPosts, parseAuthors } from '@/lib/data-utils'
import { calculateWordCountFromHtml } from '@/lib/server-utils'
import { readingTime } from '@/lib/utils'

export const prerender = true

export const GET: APIRoute = async () => {
  const posts = await getAllPosts()
  const base = SITE.href.replace(/\/$/, '')
  const items = await Promise.all(
    posts.map(async (post) => {
      const authors = await parseAuthors(post.data.authors ?? [])
      const wordCount = calculateWordCountFromHtml(post.body ?? '')
      return {
        id: post.id,
        title: post.data.title,
        description: post.data.description,
        url: `${base}/blog/${post.id}/`,
        date: post.data.date.toISOString(),
        tags: post.data.tags ?? [],
        authors: authors.map((author) => author.name),
        wordCount,
        readingTime: readingTime(wordCount),
      }
    }),
  )

  return new Response(
    JSON.stringify(
      {
        site: base,
        generatedAt: new Date().toISOString(),
        count: items.length,
        posts: items,
      },
      null,
      2,
    ),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      },
    },
  )
}
