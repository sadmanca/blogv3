/**
 * Canonical Cloudflare `_headers` content, generated into the build output by
 * `astro.config.ts`. Kept here (rather than read back from `public/_headers`) so the
 * deployed header rules are always the ones from the current commit, even when a
 * CI build cache restores an older copy of the public directory.
 *
 * Keep `public/_headers` in sync with this file (it is still read by local tooling).
 */
export function buildHeadersContent() {
  return `/_astro/*
  Cache-Control: public, max-age=31536000, immutable

# Stable, versionless assets get a week of browser cache (Cloudflare revalidates in background).
# /_astro/* hashed assets are handled by the rule above.
/fonts/*
  Cache-Control: public, max-age=604800, must-revalidate
/performance.js
  Cache-Control: public, max-age=604800, must-revalidate
/hardcover-covers/*
  Cache-Control: public, max-age=604800, must-revalidate
/hardcover-covers-large/*
  Cache-Control: public, max-age=604800, must-revalidate
/katex/*
  Cache-Control: public, max-age=604800, must-revalidate
/static/*
  Cache-Control: public, max-age=604800, must-revalidate
/og/*
  Cache-Control: public, max-age=604800, must-revalidate
/api/posts.json
  Access-Control-Allow-Origin: *
  Access-Control-Expose-Headers: ETag
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
/api/reading.json
  Access-Control-Allow-Origin: *
  Access-Control-Expose-Headers: ETag
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
/api/watching.json
  Access-Control-Allow-Origin: *
  Access-Control-Expose-Headers: ETag
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
/api/photos.json
  Access-Control-Allow-Origin: *
  Access-Control-Expose-Headers: ETag
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
/api/stories.json
  Access-Control-Allow-Origin: *
  Access-Control-Expose-Headers: ETag
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
/feed.json
  Content-Type: application/feed+json; charset=utf-8
  Cache-Control: public, max-age=0, must-revalidate
/rss.xml
  Content-Type: application/rss+xml; charset=utf-8
  Cache-Control: public, max-age=0, must-revalidate
/llms.txt
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
`
}
