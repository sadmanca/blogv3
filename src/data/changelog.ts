export type ChangelogEntry = {
  date: string
  title: string
  description: string
  tags: string[]
  items: string[]
  href?: string
}

/**
 * Hand-curated What's new on sadman.ca. Keep newest first. Dates are ISO
 * (YYYY-MM-DD) and rendered as human-readable labels on /changelog/.
 */
export const CHANGELOG: ChangelogEntry[] = [
  {
    date: '2026-12-31',
    title: 'Book & poster grids now magnify like the macOS dock',
    description:
      'Hovering a cover in a book or Trakt grid (and the watching library) now grows the cover itself, with neighbours easing up smoothly — instead of a clipped in-place zoom.',
    tags: ['reading', 'watching', 'polish', 'design'],
    href: '/reading/',
    items: [
      'Pointer-tracked dock magnification: the cover under the cursor scales up to 1.3× and lifts with a soft shadow while neighbours in the same row only get a subtle nudge (1–4%)',
      'Removed the paint containment that was clipping hovered covers inside their grid cell, so the image now visibly grows beyond its cell',
      'Applies to /reading/, /watching/, yearly reading/watching posts, and /year/<year>/ pages; skipped on touch devices and with prefers-reduced-motion',
      'Click-to-zoom (MediumZoom), year filter chips, and library filters keep working unchanged',
    ],
  },
  {
    date: '2026-12-30',
    title: '2026 in review, a Library, Now, Photos upgrades & two more arcade games',
    description:
      'A big end-of-year batch: a tabbed Library hub, Year in Review pages for every year, a Now page, album filters + filmstrip + slideshow in Photos, 2026 reading/watching wrap-ups, and two new arcade games.',
    tags: ['library', 'photos', 'arcade', 'stats', 'seo', 'new'],
    href: '/library/',
    items: [
      'New /library/ hub: Reading and Watching tabs with recent covers, top-rated lists, stats, and links to the full shelves',
      'Year in Review pages at /year/<year>/ (2012–2026 where data exists): totals, average ratings, reading/screen grids, highest-rated lists, writing from that year, and a year switcher',
      '2026 wrap-up posts: “What I read in 2026” and “What I watched in 2026” (28 posts total)',
      'New /now/ page and a homepage Now strip with the latest book, screen title, photos, and writing',
      'Photos upgrades: album filter chips (UofT Capstone, Gym, Portraits), arrow-key grid navigation, viewer filmstrip thumbnails, slideshow play/pause, share + download buttons, and a `photos:suggest` curation helper',
      'Stories: added books-2024 and watched-2024 highlights (9 highlights total)',
      'Arcade: Passport Match (a memory game with 8 country pairs) and Sadman Trivia (5 questions from real site data) — 5 games total',
      '/stats/ expanded: pages per year, book rating distribution, titles watched per year, screen rating distribution, most active month, active months, and longest monthly posting streak',
      'Platform: JSON-LD structured data (WebSite, Person, BlogPosting, BreadcrumbList), /llms.txt, an explicit AI crawler policy in robots.txt, a skip-to-content link, and /api/photos.json + /api/stories.json',
    ],
  },
  {
    date: '2026-12-30',
    title: 'Stories got Instagram gestures + a new Photos page',
    description:
      'Stories now advance on tap, switch on swipe, and pause on hold — and /photos/ is a new gallery with masonry/timeline layouts and infinite or paged loading.',
    tags: ['stories', 'photos', 'ramka', 'design'],
    href: '/photos/',
    items: [
      'Stories viewer: tap right/left to step through slides, hold to pause, swipe left/right (or use the side arrows) to switch stories, arrow-key navigation, story position pill, and photo covers on the story rings',
      'New /photos/ page: a curated gallery that opens in a Ramka lightbox with zoom, swipe/arrow navigation, captions, credits, post links, and shareable ?p= links',
      'Two layout views (Masonry / Timeline) and two loading styles (Infinite / Pages), remembered in localStorage and URL parameters',
      'JS-enhanced masonry packs new batches into the shortest column without shifting existing tiles; timeline groups photos by year',
    ],
  },
  {
    date: '2026-12-30',
    title: 'Watching, stats, guestbook passport map, seasonal touches, an API & a hidden arcade',
    description:
      'A batch of new corners of the site: a browseable media library, a zero-JS stats dashboard, a dotted guestbook map, optional seasonal flourishes, a public JSON API, and three tiny games.',
    tags: ['new', 'guestbook', 'seasonal', 'api', 'arcade'],
    items: [
      '/watching/ — Trakt movies & shows library with ratings distribution, top-rated lists, and type/rating/decade filters',
      '/stats/ — “By the numbers” dashboard generated at build time, pure static SVG charts, zero page JS',
      'Guestbook passport map: coarse country from Cloudflare edge headers renders a dotted world map with country chips (no IP stored)',
      'Guestbook memories: “A year ago in the guestbook…” card surfacing older stamps',
      'Opt-in seasonal touches: ~96 holiday/fun-day themes, ambient seasons, particles, masthead badge, and a /seasonal/ calendar + footer toggle',
      'Public JSON API at /api/posts.json, /api/reading.json, /api/watching.json (+ docs at /api/) with CORS and caching',
      '/changelog/ and /colophon/ pages, OpenSearch XML, /search/ landing, security.txt, humans.txt, improved 404, and post-footer “Edit on GitHub” links',
      '/arcade/ — three slightly hidden mini games (Book Spine Stack, Post Guess, Typing Sprint) plus a Konami code secret',
    ],
    href: '/stats/',
  },
  {
    date: '2026-12-30',
    title: 'Reading moved to Hardcover + a brand new reading page',
    description:
      'Goodreads data fully replaced by Hardcover (with a committed snapshot fallback and a sync script), and /reading/ rebuilt around it.',
    tags: ['reading', 'hardcover', 'redesign'],
    href: '/reading/',
    items: [
      'Hardcover GraphQL loader (hardcover_read_books + hardcover_activity) with live build-time fetch and snapshot fallback',
      'bun run hardcover:sync mirrors covers into public/hardcover-covers and public/hardcover-covers-large',
      'Reading page hero, stats row (books, pages, average rating, top author), compact recent activity, year filter chips, and half-star ratings',
      '2024/2025 reading posts, zoom previews, and the books-2025 story now use Hardcover data',
      'Removed the old Goodreads snapshot, covers, components, and astro-loader-goodreads dependency',
    ],
  },
  {
    date: '2026-12-30',
    title: 'Astro integrations, homepage masthead, and a quieter activity feed',
    description:
      'Added astro-auto-import, astro-indexnow, and astro-dither, and condensed the reading activity feed to a compact list.',
    tags: ['tooling', 'design', 'seo'],
    items: [
      'astro-auto-import auto-imports 9 MDX components (removed 44 manual imports across 19 posts)',
      'astro-indexnow submits changed HTML pages on Workers Builds with a committed hash cache',
      'astro-dither paints a subtle purple aurora masthead at the top of the homepage bio card',
      'Deterministic Marquee shuffle/colours so SSR, hydration, and page hashes stay stable',
      'Reading recent activity switched to a compact two-column row list',
    ],
  },
  {
    date: '2026-12-29',
    title: 'Stories, smarter image zoom, and SadmanGPT polish',
    description:
      'Instagram-style story highlights arrived, grid images finally zoom to high resolution, and SadmanGPT got a smoother chat experience.',
    tags: ['stories', 'reading', 'sadman-gpt'],
    href: '/stories/',
    items: [
      '7 curated Stories highlights with auto-advance, hold-to-pause, video slide, deep links, and seen rings',
      'Homepage Stories tray and a dedicated /stories/ page',
      'Goodreads/Trakt grid covers now open high-res MediumZoom previews (data-zoom-hires)',
      'SadmanGPT: compact source chips, streaming cursor, retry button, jump-to-latest pill, touch-friendly controls',
    ],
  },
  {
    date: '2026-12-29',
    title: 'Guestbook visitor passport',
    description:
      'A proper little corner of the internet for visitors: sign the guestbook, get a procedural stamp, and collect stickers.',
    tags: ['guestbook', 'community'],
    href: '/guestbook/',
    items: [
      'Passport-card sign form with live stamp and portrait previews',
      'Hall of Fame, sticker reactions, card/list views, and random stamp',
      'Guestbook RSS + JSON feeds and a yearly yearbook',
      'Moderation CLI for pinning, hiding, replying, and deleting entries',
    ],
  },
  {
    date: '2026-12-29',
    title: 'Ask SadmanGPT + foundational site upgrades',
    description:
      'A retrieval-augmented AI assistant for the blog, plus feeds, previews, and reading conveniences that make the site feel more complete.',
    tags: ['sadman-gpt', 'feeds', 'reading'],
    items: [
      'SadmanGPT (/sadman-gpt/): Workers AI embeddings + streaming SSE answers with sources',
      'Build-time OG cards (Satori + Resvg), full-content RSS and JSON Feed',
      'Reading progress HUD, resume pill, and continue-reading cards',
      'Hover link previews and a keyboard-driven command palette (Ctrl/⌘ K)',
    ],
  },
]
