import type { CollectionEntry } from 'astro:content'
import relatedPostsData from '@/generated/related-posts.json'
import { getAllPosts } from '@/lib/data-utils'

interface RelatedPostRef {
  id: string
  score: number
}

const RELATED_POSTS = relatedPostsData as Record<string, RelatedPostRef[]>

export async function getRelatedPosts(
  postId: string,
  limit = 3,
): Promise<CollectionEntry<'blog'>[]> {
  const candidates = RELATED_POSTS[postId] ?? []
  if (candidates.length === 0) return []

  const posts = await getAllPosts()
  const byId = new Map(posts.map((post) => [post.id, post]))
  const bySlug = new Map(
    posts
      .filter((post) => typeof post.data.slug === 'string' && post.data.slug.trim())
      .map((post) => [post.data.slug!.trim(), post]),
  )

  const related: CollectionEntry<'blog'>[] = []
  for (const candidate of candidates) {
    if (candidate.id === postId) continue
    const entry = byId.get(candidate.id) ?? bySlug.get(candidate.id)
    if (!entry || entry.data.draft) continue
    if (related.some((item) => item.id === entry.id)) continue
    related.push(entry)
    if (related.length >= limit) break
  }

  return related
}
