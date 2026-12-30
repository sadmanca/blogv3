import { STORIES } from '@/data/stories'
import { getAllPostsAndSubposts, getCombinedReadingTime } from '@/lib/data-utils'
import type { PublicStory, StorySlide } from '@/lib/story-types'
import { getThumbnailColors } from '@/lib/thumbnail-colors'
import { formatDate } from '@/lib/utils'
import { lookupIcon } from '../../scripts/lib/icons.mjs'

/** Best cover / thumbnail image for a story (same order as the highlight card). */
export function getStoryCover(story: PublicStory): string | undefined {
  return (
    story.slides.find((slide) => slide.type === 'image' && slide.fit === 'cover')?.src ??
    story.slides.find((slide) => slide.type === 'image')?.src ??
    story.slides[0]?.poster ??
    story.slides[0]?.src
  )
}

export async function getStories(): Promise<PublicStory[]> {
  const posts = await getAllPostsAndSubposts()
  const byId = new Map(posts.map((post) => [post.id, post]))
  const stories: PublicStory[] = []

  for (const definition of STORIES) {
    const post = byId.get(definition.postId)
    if (!post) {
      console.warn(`[stories] skipping "${definition.id}": post "${definition.postId}" was not found`)
      continue
    }
    const iconName = post.data.thumbnailIcon || 'lucide:file-text'
    const icon = lookupIcon(iconName)
    const colors = getThumbnailColors(post.data)
    const slides: StorySlide[] = definition.slides
      .map((slide, index): StorySlide | null => {
        const src = slide.video || slide.image
        if (!src) return null
        return {
          id: `${definition.id}-slide-${index + 1}`,
          type: slide.video ? 'video' : 'image',
          src,
          poster: slide.poster,
          alt: slide.alt,
          caption: slide.caption,
          fit: slide.fit ?? (slide.video ? 'contain' : 'cover'),
          durationMs: slide.durationMs,
        }
      })
      .filter((slide): slide is StorySlide => Boolean(slide))
    if (slides.length === 0) continue

    stories.push({
      id: definition.id,
      title: definition.title,
      shortTitle: definition.shortTitle,
      tag: definition.tag,
      settings: definition.settings,
      description: definition.description,
      postId: post.id,
      postUrl: `/blog/${post.id}/`,
      postTitle: post.data.title,
      dateLabel: formatDate(post.data.date),
      readTime: await getCombinedReadingTime(post.id),
      icon: {
        name: iconName,
        body: icon.body,
        width: icon.width,
        height: icon.height,
        left: icon.left,
        top: icon.top,
      },
      colors,
      slides,
    })
  }

  return stories
}
