import type { APIRoute } from 'astro'
import { getCollection } from 'astro:content'
import { SITE } from '@/consts'
import { getAllPosts } from '@/lib/data-utils'

export const prerender = true

export const GET: APIRoute = async () => {
  const base = SITE.href.replace(/\/$/, '')
  const [posts, books, movies, shows] = await Promise.all([
    getAllPosts(),
    getCollection('hardcover_read_books'),
    getCollection('trakt_watched_movies'),
    getCollection('trakt_watched_shows'),
  ])

  const formatDate = (date: Date) => date.toISOString().slice(0, 10)
  const page = (label: string, path: string, note: string) =>
    `- [${label}](${base}${path}): ${note}`

  const postLines = posts.map((post) => {
    const tags = post.data.tags?.length ? ` [${post.data.tags.join(', ')}]` : ''
    return `- [${post.data.title}](${base}/blog/${post.id}/) (${formatDate(post.data.date)})${tags}: ${post.data.description}`
  })

  const body = `# ${SITE.title} — sadman.ca

> Personal blog of Sadman Hossain, a software engineer in Toronto who writes about software, books, movies, side projects, and life. Everything is statically generated at build time; no tracking beyond privacy-friendly page analytics.

## Quick facts

- Author: Sadman Hossain (software engineer at CPP Investments, Toronto)
- Site: ${base}/
- Content: ${posts.length} posts, ${books.length} books read, ${movies.length} movies watched, ${shows.length} shows watched
- Feeds: [RSS](${base}/rss.xml), [JSON Feed](${base}/feed.json)
- Public JSON API: [API docs](${base}/api/) — posts, reading, watching, photos, and stories
- Guestbook: [${base}/guestbook/](${base}/guestbook/) — visitors can sign with a procedural passport stamp

## Key pages

${page('Home', '/', 'Latest posts, stories, reading/watching snapshot, and site links.')}
${page('About', '/about/', 'Who Sadman is, what he works on, and how to get in touch.')}
${page('Blog', '/blog/', 'All posts, newest first.')}
${page('Library', '/library/', 'Reading and watching together: recent books, recent screen, top-rated lists, and stats.')}
${page('Reading', '/reading/', 'Full Hardcover shelf with year filters, ratings, covers, and recent activity.')}
${page('Watching', '/watching/', 'Trakt movies and shows with ratings distribution, top-rated lists, and type/rating/decade filters.')}
${page('Year in review', '/year/2026/', 'Books, screen, and writing for a given year (for example /year/2025/, /year/2024/).')}
${page('Now', '/now/', 'What Sadman is reading, watching, writing, and photographing right now.')}
${page('Stats', '/stats/', 'By-the-numbers dashboard: writing charts, reading/screen ratings, top tags, guestbook countries.')}
${page('Photos', '/photos/', 'Curated photo gallery with masonry/timeline views, albums, and a full-screen viewer.')}
${page('Stories', '/stories/', 'Instagram-style story highlights with photos and posters.')}
${page('Projects', '/projects/', 'Side projects and open-source work.')}
${page('Guestbook', '/guestbook/', 'Visitor passport with stamps, countries, and reactions.')}
${page('Arcade', '/arcade/', 'Slightly hidden mini games (Book Spine Stack, Post Guess, Typing Sprint, Passport Match, Sadman Trivia).')}
${page('Changelog', '/changelog/', 'What is new on sadman.ca.')}
${page('Colophon', '/colophon/', 'Stack, typography, integrations, and credits.')}

## Posts

${postLines.join('\n')}

## Machine-readable

- [llms.txt](${base}/llms.txt): This file — a plain-text guide for language models.
- [RSS](${base}/rss.xml): Full-content RSS feed.
- [JSON Feed](${base}/feed.json): Full-content JSON Feed 1.1.
- [API docs](${base}/api/): JSON endpoints with CORS and caching:
  - ${base}/api/posts.json
  - ${base}/api/reading.json
  - ${base}/api/watching.json
  - ${base}/api/photos.json
  - ${base}/api/stories.json
- [Guestbook feed](${base}/guestbook/feed.json) and [RSS](${base}/guestbook/feed.xml)
- [Search](${base}/search/?q=): Site search, or ask [SadmanGPT](${base}/sadman-gpt/)
- [Sitemap](${base}/sitemap-index.xml)

## Usage notes

- Public pages and feeds may be read, summarized, and quoted with attribution to sadman.ca.
- Ratings: books use 1–5 stars (half stars possible), screen titles use 1–10.
- Dates on posts and library entries are usually in UTC. Year-in-review pages group by UTC year.
- Guestbook entries are public; please do not treat usernames or messages as contact information.
- Prefer linking to the canonical URLs above; baked HTML routes end with a trailing slash.
`

  return new Response(body, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  })
}
