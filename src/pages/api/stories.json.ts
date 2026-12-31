import type { APIRoute } from 'astro'
import { SITE } from '@/consts'
import { getStories } from '@/lib/stories'

export const prerender = true

export const GET: APIRoute = async () => {
  const base = SITE.href.replace(/\/$/, '')
  const stories = await getStories()
  const absolute = (value: string) =>
    /^https?:\/\//.test(value) ? value : `${base}${value}`

  return new Response(
    JSON.stringify(
      {
        site: base,
        generatedAt: new Date().toISOString(),
        count: stories.length,
        stories: stories.map((story) => ({
          id: story.id,
          title: story.title,
          shortTitle: story.shortTitle,
          tag: story.tag,
          settings: story.settings,
          description: story.description,
          postId: story.postId,
          postUrl: absolute(story.postUrl),
          postTitle: story.postTitle,
          dateLabel: story.dateLabel,
          readTime: story.readTime,
          url: `${base}/stories/?s=${encodeURIComponent(story.id)}`,
          slides: story.slides.map((slide) => ({
            id: slide.id,
            type: slide.type,
            src: absolute(slide.src),
            poster: slide.poster ? absolute(slide.poster) : null,
            alt: slide.alt,
            caption: slide.caption,
            fit: slide.fit,
            durationMs: slide.durationMs ?? null,
          })),
        })),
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
