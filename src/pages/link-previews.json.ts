import type { APIRoute } from 'astro'
import { getAllPostsAndSubposts, getCombinedReadingTime } from '@/lib/data-utils'
import { getThumbnailColors } from '@/lib/thumbnail-colors'
import { formatDate } from '@/lib/utils'
import { lookupIcon } from '../../scripts/lib/icons.mjs'

export const prerender = true

export const GET: APIRoute = async () => {
  const posts = await getAllPostsAndSubposts()
  const previews: Record<
    string,
    {
      title: string
      description: string
      date: string
      readTime: string
      icon: { body: string; width: number; height: number; left: number; top: number }
      colors: { bgLight: string; iconLight: string; bgDark: string; iconDark: string }
    }
  > = {}

  for (const post of posts) {
    const colors = getThumbnailColors(post.data)
    previews[`/blog/${post.id}/`] = {
      title: post.data.title,
      description: post.data.description,
      date: formatDate(post.data.date),
      readTime: await getCombinedReadingTime(post.id),
      icon: lookupIcon(post.data.thumbnailIcon || 'lucide:file-text'),
      colors,
    }
  }

  return new Response(JSON.stringify({ posts: previews }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  })
}
