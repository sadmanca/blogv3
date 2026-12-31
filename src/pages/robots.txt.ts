import type { APIRoute } from 'astro'

const getRobotsTxt = (sitemapURL: URL) => `User-agent: *
Allow: /
Disallow: /api/

# AI assistants and crawlers: public pages are free to read, summarize, and
# cite with attribution to sadman.ca. Start with the curated summary at
# ${new URL('llms.txt', sitemapURL).href}
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: anthropic-ai
User-agent: PerplexityBot
User-agent: Google-Extended
User-agent: Applebot-Extended
User-agent: CCBot
Allow: /
Allow: /llms.txt
Allow: /feed.json
Allow: /rss.xml
Disallow: /api/

Sitemap: ${sitemapURL.href}
`

export const GET: APIRoute = ({ site }) => {
  const sitemapURL = new URL('sitemap-index.xml', site)
  return new Response(getRobotsTxt(sitemapURL), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
