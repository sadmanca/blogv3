# AGENTS.md

## Resource usage (CPU / RAM)

This machine is RAM-constrained: 7.37 GB total physical RAM (6 logical cores, AMD Ryzen 5 4500U). Browsers, VS Code, etc. typically leave only ~0.3–1 GB of physical RAM free, though the page file provides commit headroom. Measured in this repo (Astro 7.5.4 / Node 24.22.1):

- `astro check`: ~60–120 s, ~540–620 MB peak Node working set (also fetches Trakt/TMDB content).
- `astro build`: ~80–92 s, ~700 MB peak Node working set.
- `bun run build` (`astro check && astro build`): ~162 s, ~763 MB peak working set, free physical RAM dipped to ~0.15 GB.

**RAM is the bottleneck; CPU is not.** CPU caps are usually unnecessary.

### Default: limits OFF, ask once

- Resource limiting is **off by default**. Do not apply limits or add monitoring overhead unless the user has opted in.
- The first time the user asks you to run a command in this project, ask once whether they want CPU/RAM limits applied to commands you run (e.g. cap Node heap; CPU caps usually aren't needed). Remember their answer for **all** later commands — do not ask again.
- Persist the answer in `.agent-resource-policy.json` (gitignored) so future sessions follow it without asking. If that file exists, read and honor it instead of asking. Example:
  ```json
  { "limitResources": true, "ramLimitMb": 1536, "cpuLimit": "none" }
  ```
- If the user declines limits, run commands normally. If they opt in, follow the guidance below.

### When limits are enabled

Before running anything heavy (installs, builds, dev/preview servers, tests), check current usage:

```powershell
# RAM / commit
Get-CimInstance Win32_OperatingSystem |
  Select-Object @{n='TotalGB';e={[math]::Round($_.TotalVisibleMemorySize/1MB,2)}},
                @{n='FreeGB';e={[math]::Round($_.FreePhysicalMemory/1MB,2)}},
                @{n='CommitFreeGB';e={[math]::Round($_.FreeVirtualMemory/1MB,2)}}

# Top memory users
Get-Process | Sort-Object WorkingSet64 -Descending |
  Select-Object -First 15 Name, Id, @{n='MemMB';e={[math]::Round($_.WorkingSet64/1MB,1)}}

# CPU load
(Get-CimInstance Win32_Processor).LoadPercentage
```

- **RAM:** cap Node's V8 heap for builds/installs, e.g. `$env:NODE_OPTIONS='--max-old-space-size=1536'` (`1536` is sensible for this repo; `1024` is fine for lighter commands like `astro check` / `cf`). This caps the JS heap, not total process RSS — sample `Get-Process node | Measure-Object WorkingSet64 -Sum` if you need actual usage. Keep heavy commands sequential; never run multiple builds/installs/servers at once. If free physical RAM is critically low (<~300 MB), warn the user before starting a heavy command.
- **CPU:** do **not** cap CPU affinity or thread counts by default. Only add CPU limits (e.g. 2-core affinity, `UV_THREADPOOL_SIZE`/`GOMAXPROCS`) if the user asks or the system is clearly CPU-saturated.
- Avoid `npm run dev` / long-running servers unless asked; prefer `bun run build` + a short `astro preview` / `cf dev` preview, then shut the server down. Re-check memory afterwards.

### Project command notes

- **Node:** Astro 7.5.4 requires **Node ≥ 22.23.4**. `.node-version` pins `24.22.1` (installed via fnm; matches the Workers Builds default). The fnm default alias on this machine may still be 22.22.1 in non-login shells — run `fnm use 24.22.1` or prepend `%APPDATA%\fnm\node-versions\v24.22.1\installation` to `PATH` when running Astro commands.
- Install: `bun install --frozen-lockfile` (bun is installed and lighter than npm; keep `bun.lock` and `package-lock.json` in sync after dependency changes).
- Check: `node ./node_modules/astro/bin/astro.mjs check` (or `bun run build` for check + build).
- Build: `bun run build` / `astro build` → cf Build Output in `.cloudflare/output/v1/` (gitignored). `astro check` / `astro build` / `astro dev` read the Trakt token from KV via `cf`, so they need Cloudflare auth.
- **Cloudflare CLI:** Astro 7 + `@astrojs/cloudflare` v15 uses Cloudflare's **`cf` CLI**; Wrangler has been removed from the project. Configuration lives in `cloudflare.config.ts` (worker `blogv3`, `compatibilityDate: 2026-09-23`; adapter v15 requires ≥ `2026-08-04`); `wrangler.jsonc` is gone. `cf` 1.4.0 is installed globally and as a local devDependency; its auth is separate from Wrangler (`cf auth login`).
  - `npm run cf:login` / `cf auth login` — interactive login (or set `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`)
  - `npm run cf:whoami` — check auth
  - `npm run cf:dev` — run `cf dev` (Astro dev server in workerd)
  - `npm run preview` — `astro build && astro preview` (local workerd preview)
  - `npm run cf:deploy` — deploy existing `.cloudflare/output/v1` (`cf deploy --prebuilt`; needs auth)
  - `npm run deploy` — `astro build && cf deploy --prebuilt`
  - `cf deploy --prebuilt --dry-run` — validate the deployment without auth
  - `cf workers versions create --prebuilt --preview-alias <alias> --tag <tag> --message <msg>` — upload a preview Version + Preview URL **without** touching production traffic
  - `cf workers deployments list --worker blogv3` — check live production deployment
- `.env` is gitignored; copy `.env.example` to recreate it. It holds `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `TRAKT_REDIRECT_URI`, optional `TRAKT_CLIENT_SECRET`, `TRAKT_KV_NAMESPACE_ID`, `HARDCOVER_API_TOKEN` (build-time reading data; optional locally because the committed snapshot is the fallback), and (for build-time Workers AI embeddings) `WORKERS_AI_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`.

## Build-time integrations & generated outputs

Custom integrations run in `astro:config:setup` on every `astro check`/`astro build` (wired in `astro.config.ts`). All outputs are gitignored:

- **`zbsearch-index`** (`scripts/zbsearch-index.mjs`) → `public/zbsearch-index.json` + `public/zbsearch-static/` (search index, 214 records).
- **`lqip-map`** (`scripts/lqip-map.mjs`) → `src/generated/lqip-map.json` (73 images).
- **`related-posts`** (`scripts/related-posts.mjs`) → `src/generated/related-posts.json`; Workers AI embeddings cached in KV key `related-posts-v1`.
- **`og-cards`** (`scripts/og-cards.mjs`) → 27 PNG cards (26 posts + `site.png`) at 1200×630 in `public/og/`, served at `/og/<slug>.png` (`/og/site.png` for non-post pages), referenced as absolute `og:image`/`twitter:image` in `src/components/post-head.astro` + `page-head.astro`. Rendered with `satori` + `@resvg/resvg-js` using the committed fonts in `scripts/og-fonts/` and icons from `scripts/lib/icons.mjs` (lucide/tabler/simple-icons/clarity, shared with the build-time `/link-previews.json` endpoint). Render manifest/cache lives in `.cache/og-cards.json` keyed by content hash — cached cards are skipped; editing templates/titles regenerates only affected cards. OG cards show title, description, tags, reading time, date, and thumbnail icon. `/og/*` is cached via `public/_headers`.
- **`sadman-gpt-index`** (`scripts/sadman-gpt-index.mjs`) → `public/sadman-gpt-index.json`: ~236 chunks from all posts + the About page, each with an int8-quantized 768-dim `@cf/google/embeddinggemma-2` vector (normalized, base64) and section anchor. Embeddings are cached in KV key `sadman-gpt-index-v1` keyed by sha256(model+dimensions+document), written via the shared `cf` helpers in `scripts/lib/trakt-auth.mjs`; KV read/write failures and missing Workers AI credentials (`WORKERS_AI_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`) only emit warnings and fall back to keyword-only retrieval (`embeddingMode: 'keyword'`). Adding/editing posts only embeds the changed chunks. Build log line: `[sadman-gpt-index] Generated SadmanGPT index (...)`.

- **`last-modified`** (`scripts/last-modified.mjs`) → `src/generated/last-modified.json` (gitignored): maps each post id to its source path, GitHub blob/edit URLs, and last git commit date/sha (`git log -1`, skipped on shallow clones). `src/pages/blog/[...id].astro` renders the post footer "Last updated … · View source · Suggest changes on GitHub".

`satori` and `@resvg/resvg-js` are devDependencies (keep `bun.lock` and `package-lock.json` in sync). Note `astro check` also runs all the config:setup generators, which is why it takes ~1–3 min.

### Astro integrations (auto-import, IndexNow, dither)

- **`astro-auto-import@0.6.0`** (pinned; placed before `mdx()` in `astro.config.ts`): auto-imports the reusable MDX components so posts don't repeat imports — `Callout`, `Code`, `CodeToggle`, `GoodreadsGrid`, `TraktGrid`, `Timeline`, `TimelineEntry`, `Marquee`, `RedditPost` (`./src/components/mdx/*.astro`). Manual imports of those 9 were removed from 19 MDX posts. Add new globally available MDX components to this list (and don't duplicate manual imports in posts); other components (local `Image`, post-specific files, `Callout2` alias, etc.) stay manually imported. `src/components/magicui/marqueewrapper.tsx` (used by `Marquee.astro`) uses deterministic seeded shuffling + name-hashed avatar colours instead of `Math.random()` so SSR/hydration match and the IndexNow page hash for `/blog/find-joy-in-the-boring-bits-of-life` stays stable across builds.
- **`astro-indexnow@2.3.10`** (pinned): submits new/changed HTML pages to IndexNow after `astro build` (zero client JS). Key `d72f5e4d6efbc450ac22f0b9ed40293b` is public and served from `public/d72f5e4d6efbc450ac22f0b9ed40293b.txt`; config in `astro.config.ts` sets `buildOutputDir: './.cloudflare/output/v1/workers/default/assets'` (Cloudflare adapter's static output). Submissions are disabled on ordinary local builds; enabled on Workers Builds (`WORKERS_CI=1`/`CI=true` are injected by Cloudflare) or locally with `INDEXNOW_ENABLED=true` (`INDEXNOW_ENABLED=false` disables anywhere); `INDEXNOW_DRY_RUN=true` logs the planned batch without sending/mutating cache. **Commit `.astro-indexnow-cache.json` at the repo root** (hash cache; ephemeral Workers Builds need it so only changed pages are submitted; regenerate/update via a local enabled build or the hash script after content changes; the key gates against `https://sadman.ca/<key>.txt`). Only `index.html` routes are scanned (currently 58 pages); `404.html` and feeds aren't submitted.
- **`astro-dither@0.1.0`** (pinned; not an Astro integration plugin, a zero-React WebGL2 component library): homepage masthead in `src/pages/index.astro` renders `<DitherAurora color="#6854ff" tipColor="#c4b5fd" background="#0b0918" cell={3} speed={0.6} bloom={0.35} mask="edges" />` in a `h-28 sm:h-36 bg-[#0b0918]` aria-hidden banner at the top of the bio card (fills parent, pauses offscreen, static under reduced motion; purple matches the site accent). Other exports (`DitherEffect`, `DitherImage`, `Dither`, `DitherGlobe`, `DitherGradient`) are available for future hero/masthead experiments; give the parent an explicit height.

## Cloudflare Worker bindings & runtime routes

`cloudflare.config.ts` defines worker `blogv3` (`compatibilityDate: 2026-09-23`):

- `AI: bindings.ai({ dev: { remote: true } })` — Workers AI binding used by `POST /api/sadman-gpt` (remote proxy in local dev/preview requires `cf` auth).
- `RATE_LIMITER: bindings.rateLimit({ namespace: '20261229', simple: { limit: 6, period: 60 } })` — 6 requests / 60 s per IP (`cf-connecting-ip`) for SadmanGPT; namespace id must stay unique per account/worker. If the binding is missing the route degrades gracefully (logs a warning, no limit); if Workers Builds rejects the binding config, remove it and add a KV/in-memory fallback.
- `SESSION` KV (sessions) and `ASSETS` (static assets) are added by `@astrojs/cloudflare` v15.

Non-prerendered route: `src/pages/api/sadman-gpt.ts` (`prerender = false`, POST-only, OPTIONS/other via `ALL`). It validates JSON `{ messages: [{ role: 'user'|'assistant', content }] }` (≤24 messages, ≤4000 chars each, ≤14000 total), checks same-origin, rate-limits, lazy-loads `/sadman-gpt-index.json` through `env.ASSETS` (falls back to `fetch`), embeds the query with `@cf/google/embeddinggemma-2` using prefix `task: search result | query: `, retrieves top 6 chunks (max 2 per post, semantic + keyword hybrid), and streams SSE events `sources`, `token`, `error`, `done`. Primary model `@cf/zai-org/glm-4.7-flash` (`chat_template_kwargs: { enable_thinking: false }`), fallback `@cf/ibm-granite/granite-4.0-h-micro`; if no chunks match it answers without calling the LLM. The frontend is `src/pages/sadman-gpt.astro` + `src/components/SadmanGptChat.astro` (`/sadman-gpt/`, accepts `?q=` to auto-ask; history in localStorage `sadman-gpt-conversations-v1`). Header "Ask AI" link + More dropdown item + search palette link to it. UX polish: source links render as compact pill chips (number + title; section text only in tooltip/aria-label), the thinking label switches to "Reading N sources…", streamed text gets `.is-streaming` cursor styling (cleared by a `finished` guard that cancels any queued rAF so it cannot re-add the class after stop/finish), errors show inline with a "Try again" button (removes the failed user+assistant pair and resends), a jump-to-latest pill (`data-sg-jump-bottom`) appears only when scrolled away and the scroller overflows, input focus only happens on fine pointers, and touch devices keep delete/copy controls visible. Overrides are appended at the end of `src/styles/global.css` (`/* ── SadmanGPT polish ── */`).

Other static endpoints/pages added:

- `GET /feed.json` (`src/pages/feed.json.ts`) — JSON Feed 1.1, full `content_html` + `content_text`, OG `image`/`banner_image`, tags, authors.
- `GET /rss.xml` (`src/pages/rss.xml.ts`) — full content in `content:encoded`, categories, `dc:creator`, `atom:link`, image, language/lastBuildDate/generator/copyright, stylesheet PI `/rss.xsl`.
- `GET /rss.xsl` (`public/rss.xsl`) — pretty browser stylesheet for the RSS feed.
- `src/lib/feed.ts` renders full post HTML through `experimental_AstroContainer` with the MDX + React server renderers (`@astrojs/mdx/server.js`, `@astrojs/react/server.js`), absolutizes `href`/`src`/`srcset`/`poster`/`action` URLs to `https://sadman.ca/...`, and caches rendered HTML in-process. It warns `[feed] could not render full content for <id>` and falls back to the description if rendering fails — check build logs for `[feed]` warnings.
- `GET /link-previews.json` (`src/pages/link-previews.json.ts`) — title/description/date/readTime/icon/colors for all posts; fetched lazily on first hover by `src/scripts/controllers/link-previews.ts` (hover/focus card on internal `/blog/...` links inside `article.prose`; client never imports server-only icon modules).
- Redirects in `astro.config.ts`: `/feed`, `/feed.xml`, `/rss` → `/rss.xml`; `/jsonfeed` → `/feed.json`.

Reading progress: `src/components/ReadingProgress.astro` + `src/scripts/controllers/reading-progress.ts` (post HUD ring/percent/time left/current section, resume pill, continue-reading cards on `/` and `/blog/` page 1) store entries in localStorage key `sadman:reading-progress:v1` (entries expire after 30 days; completed at ≥97% are removed). `scroll-progress.ts` skips its old bar when `#reading-progress` exists. Search palette (`SearchDialog.astro`) embeds `/search-command-data` JSON (all post titles/URLs) for random-post navigation and lists quick commands on empty input / `>filter`; normal results append an "Ask SadmanGPT: query" link. Cross-links between posts are curated inline markdown links in `src/content/blog/*/index.mdx` using frontmatter slugs (`/blog/<slug>/`) — keep new ones contextual and verify slugs exist.

### Reading data (Hardcover)

- Books/reading activity come from Hardcover (`https://hardcover.app/@sadmanca`) via the GraphQL API (`https://api.hardcover.app/v1/graphql`); build-time auth uses `HARDCOVER_API_TOKEN` (read-only scopes: `read:me`, `read:library`, `read:catalog`, `read:journal`). `scripts/lib/hardcover.mjs` holds the queries/normalization; `src/content.config.ts` defines the `hardcover_read_books` (read shelf) and `hardcover_activity` collections. Each build fetches live data once per process when the token is set and falls back to the committed `src/data/hardcover-snapshot.json` (warning logged) when the token is missing/expired or the API fails.
- `bun run hardcover:sync` (`scripts/hardcover-sync.mjs`) refreshes the snapshot and mirrors artwork for read books + activity books into `public/hardcover-covers/<bookId>.webp` (200×300) and `public/hardcover-covers-large/<bookId>.webp` (420×630) via Hardcover's `production-img.hardcover.app/enlarge` webp resizer (`--refresh-covers` re-downloads; `--skip-covers` / `--dry-run` skip artwork or writing). Sync reads all `user_books` statuses, joins `books` metadata, pages `reading_journals` (ignoring non-reading events like prompts/lists, 100% progress pings, redundant want/rated rows; imported history uses `metadata.finished_at`/`created_at` instead of import-time `action_at`), falls back to `books` when there are no journals, and resolves missing artwork from the remote image URL. Run it after updating Hardcover and commit the snapshot + covers. Both cover folders are cached via `public/_headers`.
- `src/components/mdx/GoodreadsGrid.astro` (filename kept for existing MDX imports; used on `/reading/` and the 2024/2025 reading posts) reads `hardcover_read_books`, links titles to `https://hardcover.app/books/<slug>`, supports half-star ratings, and uses `cover`/`coverLarge` for `data-zoom-hires`. On `/reading/` it is passed `filterable` (chips for recent years + Earlier, with counts; cards carry `data-read-year`) and `/reading/` also computes the hero stats (books/pages/average/top author) and renders a compact 2-column `HardcoverActivity` list (`layout="compact"`, `latestPerBook`, limit 6: small covers, badge + title + time/rating/author rows) with full profile/activity/shelf links. Filter matching (`titlesMatch` in `scripts/lib/hardcover.mjs`) handles Goodreads-style series suffixes/subtitles and wording like `Wool Omnibus (Silo, #1)` → Hardcover `Wool`. `src/components/mdx/HardcoverActivity.astro` renders the `/reading/` activity panel from `hardcover_activity`; `/reading/` links to `/@sadmanca/books/read` and `/@sadmanca/activity`. The old Goodreads collections/components/assets/deps were removed.

### Stories (Ramka highlights)

- Instagram-style story highlights built with `@ramka/react` (`@ramka/react/lightbox`, pinned `0.2.0`; keep `bun.lock` + `package-lock.json` in sync). Curated definitions live in `src/data/stories.ts` (`STORIES`: `books-2025`, `watched-2025`, `work-study`, `pey-dashboard`, `ece496`, `cheatsheet`, `gym`); `src/lib/stories.ts` (`getStories()`) joins each `postId` with post title/date/readTime/icon/thumbnail colors and skips missing posts with a `[stories]` warning. Types in `src/lib/story-types.ts`.
- Static page `/stories/` (`src/pages/stories.astro`: hero, ring tray, highlight cards) + `src/components/StoriesTray.astro` (also embedded above ContinueReading on `/`). Styling lives in `src/styles/stories.css` (imported only by the tray). The tray emits `<script type="application/json" id="stories-data">`; ring links are `/stories/?s=<id>` with `data-story-open`.
- Client logic `src/scripts/controllers/stories.ts` (registered in `controllers/index.ts`) is lightweight and lazy-loads the `src/scripts/stories-viewer.tsx` chunk only on hover/focus/pointerdown/click. A capture-phase click handler beats ClientRouter so opening a ring on `/` (or a highlight card) doesn't navigate or change the URL; deep links `/stories/?s=<id>` open directly (and sync `?s` on `/stories/`). Seen rings persist in localStorage `sadman:stories-seen:v1` (toggles `.is-seen` / `data-story-seen`).
- Viewer (`stories-viewer.tsx`: React root + Ramka controlled lightbox, overlay CSS `.st-*`): auto-advance 5.2s per image (last image 8s) or video duration, rAF progress segments, hold-to-pause, arrow keys/Escape, click outside the frame closes, `viewTransition={false}`, finalFocus restore, and a "Read the full post" CTA on the last slide. `StoryVideo` plays only when its slide is active, open, and not paused.
- Committed assets: `public/stories/**` (TMDB w780 `watched/` posters, optimized webp for `ece496/` and `gym/`, trimmed 14s/1.8 MB `pey-dashboard.mp4` + `pey-dashboard-poster.webp`) and the `books-2025` slides under `public/hardcover-covers-large/*.webp` (mirrored by `hardcover:sync`; also used for reading grids + zoom). Stories links are also in the More dropdown and command palette.

### Image zoom (book / Trakt grids + MediumZoom)

`src/components/MediumZoom.astro` handles `img.zoom-image` clicks in a capture-phase listener (beats anchor navigation and medium-zoom's bubble handler). It supports `data-zoom-hires`: on click it swaps the hi-res source in, waits for load, opens the zoom, and restores the original `src`/`srcset`/`sizes` on close; a load error falls back to native resolution. Legacy `data-zoom-src` attributes are ignored (temporarily removed while opening so medium-zoom doesn't fetch missing content paths and just uses the built responsive image). `src/components/mdx/GoodreadsGrid.astro` and `src/components/mdx/TraktGrid.astro` no longer wrap covers/posters in external `<a>`; the images carry `zoom-image` + `data-zoom-hires` (Hardcover large cover for books; TMDB `w200` → `w780` for posters), while the title links point to Hardcover/IMDb.

### Watching, stats, API, docs & site extras

- **`/watching/`** (`src/pages/watching.astro`, `/media` redirects here): Trakt movies/shows library (468 movies + 87 shows at 2026-12-30) with stats row, pure static ratings-distribution bars (movies vs shows), top-rated movie/show lists, and client-side filters by type (`data-media-type`), rating (`data-media-rating`: 10/9+/8+/7+) and decade (`data-media-decade`, recent decades + Earlier), updating `Showing N of M`. Cards use remote TMDB posters with `zoom-image` + `data-zoom-hires` (`w200` → `w780`). Also added to More dropdown, command palette (`>watching`), footer, `/api/watching.json`, and stats page.
- **`/stats/`** (`src/pages/stats.astro`): "By the numbers" dashboard generated at build time, zero page JS: summary cards (posts, words, books, screen titles, guestbook stamps, Stories), writing-by-year SVG bar chart, month×year SVG writing heatmap, year table, reading panel (books/year bars + top authors), screen panel (top-rated lists), top tags bars, and guestbook passport panel (fetch `https://sadman.ca/api/guestbook` at build with 5s timeout + graceful unavailable fallback; adds country counts from entries). Writing word counts use `calculateWordCountFromHtml` from `src/lib/server-utils.ts`.
- **`/changelog/` + `/colophon/`** (`src/data/changelog.ts` drives the changelog timeline; colophon documents the stack, typography, integrations, credits). Linked from the footer.
- **Public JSON API**: static endpoints `src/pages/api/posts.json.ts`, `reading.json.ts`, `watching.json.ts` (build-time generated, 26 posts / 135 books / 468 movies + 87 shows) + docs page `src/pages/api/index.astro` at `/api/`. CORS (`Access-Control-Allow-Origin: *`, exposes `ETag`), 1h cache + 24h stale-while-revalidate set in `public/_headers` (Cloudflare static assets provide `ETag` + 304s on `If-None-Match`; they do not add `Last-Modified`).
- **OpenSearch + search landing**: `public/opensearch.xml`, `<link rel="search">` in `head.astro`, and `/search/` (`src/pages/search.astro`). `SearchDialog.astro` auto-opens the palette with `?q=` on `/search/`; the dialog input is pre-filled and searched. OpenSearch template points at `https://sadman.ca/search/?q={searchTerms}`.
- **Static trust/identity files**: `public/.well-known/security.txt` (contact/expires 2028-12-31/canonical/policy), `public/humans.txt` (team/thanks/site stack). `public/opensearch.xml` is linked in head.
- **404** (`src/pages/404.astro`): search button (`data-search-open`), random post (`data-random-post`), home link, latest 3 posts (build-time `getRecentPosts(3)`), quick links (All posts, Tags, Reading, Guestbook, Stats, Arcade).
- **`TASKS.md`** at the repo root is the living task list (shipped items, open follow-ups, queued ideas); update it when features ship.

### Seasonal touches & Arcade

- **Seasonal themes** (`src/data/seasonal-themes.ts`, `src/scripts/controllers/seasonal.ts`, `src/styles/seasonal.css` imported globally in `layout.astro`): opt-in via localStorage `sadman:seasonal:v1` (`'on'`/`'off'`, default off); footer button + `/seasonal/` page (`src/pages/seasonal.astro`, next-year calendar generated by scanning `SEASONAL_THEMES`) toggle it with `[data-seasonal-toggle]`. ~96 special-date themes (fixed dates, spans, nth weekdays, Easter computus, day-of-year for Programmers' Day, lunar tables 2026–2030 for Lunar New Year/Holi/Ramadan/Eid/Diwali/Mid-Autumn/Hanukkah, site-iversary Aug 17; optional `PERSONAL_BIRTHDAY_MONTH_DAY` in the theme file) plus ambient spring/summer/autumn/winter backdrops (lowest priority) and priority-based conflict resolution (`getActiveTheme`, `getMatchingThemes`, `getThemeCalendar`). When on, sets `html[data-seasonal-theme]` + `--seasonal-accent` (tints header logo dot), appends `.seasonal-particles.seasonal-effect-{fall|rise|twinkle|burst}` (24–26 CSS-animated glyph spans, 10 static under `prefers-reduced-motion`), updates homepage masthead badge `[data-seasonal-masthead]` and footer `[data-seasonal-toggle-label]`. Controller also listens for the Konami code (`↑↑↓↓←→←→BA`, ignored in inputs): dispatches `sadman:konami`, pops temporary confetti, and shows a `.konami-toast` linking to `/arcade/?konami=1` (or triggers secret mode on `/arcade/`).
- **`/arcade/`** (`src/pages/arcade.astro` + `src/styles/arcade.css`, lazily loaded `src/scripts/arcade.ts` via `src/scripts/controllers/arcade.ts`; pass data as JSON scripts `#arcade-books-data`, `#arcade-posts-data`, `#arcade-sentences-data`): three tiny games — **Book Spine Stack** (canvas stacker using Hardcover covers, click/Space/Enter to drop, best localStorage `sadman:arcade:stack:v1`), **Post Guess** (hangman on post titles, 6 misses, on-screen + physical keyboard, streak/best `sadman:arcade:guess:streak:v1` / `:best:v1`), **Typing Sprint** (type a post description, live span highlighting/WPM/accuracy, best `sadman:arcade:type:v1`). Each has a copy-score button. Slightly hidden entry points: footer link, `/404/` link, command palette `>arcade` / "Play mini games", and Konami code; `?konami=1` or the `sadman:konami` event reveals `[data-arcade-secret]` and `.arcade-app.is-konami` accent styling. No accounts/tracking.

### Guestbook (visitor passport)

- Static page `/guestbook/` (`src/pages/guestbook/index.astro` + `src/components/GuestbookApp.astro`) with a live passport-card sign form, procedural rubber stamp + portrait preview, Hall of Fame (pinned entries), card/list view toggle, random stamp, and sticker reactions. `/guestbook/yearbook/` is the yearly travel-journal yearbook. Shared styling: `src/styles/guestbook.css` (imported only on guestbook pages; Caveat handwriting font at `public/fonts/Caveat-latin.woff2`).
- Client logic lives in `src/scripts/controllers/guestbook.ts`, which lazy-imports `src/scripts/guestbook-page.ts` or `src/scripts/guestbook-yearbook.ts` only on guestbook pages. Shared constants/types and deterministic SVG renderers (`renderStampSvg`, `renderPortraitSvg`, `buildMrz`) are in `src/lib/guestbook-shared.ts`.
- Runtime storage: `GUESTBOOK_KV` in `cloudflare.config.ts` binds the existing `blogv3-build-state` KV namespace (`dea50d8b767f45db819c1cde8f2526db`); entries are stored under `guestbook:v1:entry:<id>`. Local preview uses local KV state (no `dev.remote`), production uses the real namespace. KV is eventually consistent; the POST response returns the new entry and merged stats so the signer sees it immediately, and `GET /api/guestbook` + feeds read the KV list fresh on each request (there is no Worker-side entry cache).
- Routes (all `prerender = false`): `GET/POST /api/guestbook` (`src/pages/api/guestbook.ts` — list entries+stats or create entry; validation: name/message lengths, single-line cleanup, website normalization, honeypot `company`, 1.2s timing trap, 1-link max in message, basic spam filter, same-origin check, `RATE_LIMITER` key `guestbook:sign:<ip>`); `POST /api/guestbook-react` (`src/pages/api/guestbook-react.ts` — increments sticker count for allowed sticker ids, `RATE_LIMITER` key `guestbook:react:<ip>`); `GET /guestbook/feed.xml` + `GET /guestbook/feed.json` (dynamic guestbook RSS/JSON feeds). `/passport` redirects to `/guestbook/`.
- Server helpers in `src/lib/guestbook-server.ts` (KV list/read/write, validation, stats, feed builders). Verification note: values are rendered with `textContent` (never raw HTML); only deterministic SVGs are injected via `innerHTML` with escaped inputs.
- Moderation CLI: `node scripts/guestbook-admin.mjs` (also `npm run guestbook:admin`) talks directly to KV via `cf`: `list`, `show <id>`, `pin/unpin <id>`, `hide/unhide <id>`, `reply <id> <text>` / `unreply <id>`, `delete <id>`, `seed [--force]` (writes pinned welcome entry `welcome01`). Pin entries for the Hall of Fame, hide spam, add "Note from Sadman" replies. Because KV is eventually consistent, admin changes may take a short while to appear on the live site depending on edge propagation.

- Passport map & memories (added 2026-12-30): new entries store a coarse `country` (ISO alpha-2) from `getClientCountry(request)` (`request.cf.country` or `cf-ipcountry` header; no IP stored, no prompt; `XX`/`T1`/invalid → null; existing entries normalize to null). `PublicEntry.country` + `GuestbookStats.countries` are returned by `/api/guestbook`; `computeGuestbookStats` counts distinct countries. Guestbook page shows "A year ago in the guestbook…" (`[data-gb-memory]`, deterministic-per-day pick among entries ≥365 days old, stamp SVG + excerpt + permalink; friendly empty state) and a "Passport map" (`[data-gb-map]`, `[data-gb-map-summary]`, `[data-gb-map-legend]`): client renders an SVG from committed `src/data/world-map.json` (3716 dotted-map land dots + 250 country pin coordinates/names generated offline with dotted-map/world-countries; no runtime deps), highlights stamped countries with `.gb-map-pin`, shows flag/name/count chips, and reads "Stamps from N countries". Entry cards append the flag to Home port. Admin CLI adds `country <id> <CC|none>` (plus `[CC]` in `list`); `seed` includes `country: 'CA'` for fresh seeds. CSS lives at the end of `src/styles/guestbook.css` (`/* ── Guestbook memories ── */`, `/* ── Guestbook passport map ── */`).

## Trakt OAuth & build secrets (Cloudflare KV-backed)

Since Dec 9, 2026, Trakt caps tokenless reads of another user's profile lists (`watched/*`, `ratings/*`, `history`, etc.) to the newest 25 items (`X-Visitor-Depth: 25`). The build sends a Trakt **user OAuth** access token as `Authorization: Bearer ...` to get the full history.

Token state lives in **Cloudflare KV**, not in git and not only on one machine:

- Namespace: `blogv3-build-state` (id `dea50d8b767f45db819c1cde8f2526db`). Key: `trakt-oauth` = JSON `{ access_token, refresh_token, expires_at, ... }`. The namespace id is not a secret, but reading/writing requires Cloudflare auth.
- Shared helper: `scripts/lib/trakt-auth.mjs` (+ `trakt-auth.d.mts`). `src/content.config.ts` calls `getTraktAccessToken()`: it reads KV via the local `cf` CLI (`cf kv keys get/put --namespace-id ...`), refreshes via `POST https://auth.trakt.tv/oauth/token` when the access token is within 24h of expiry, and writes the rotated pair back to KV.
- Trakt access tokens last 7 days; refresh tokens are **single-use** and rotate on every refresh. Calls within a build are single-flight; if a refresh is rejected because another build rotated first, the helper re-reads KV before failing. Avoid concurrent builds on multiple machines.
- One-time (or recovery) login: `npm run trakt:login` (`scripts/trakt-auth.mjs`, device flow). It prints a URL + code to approve at `auth.trakt.tv/activate`, then stores the token pair in KV. Run again only if the refresh token is revoked/invalidated or KV state is missing.
- Fresh clone on any machine:
  1. `git clone` + `bun install --frozen-lockfile` (Node 24.22.1 via `.node-version` / fnm)
  2. Copy `.env.example` → `.env`; fill `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `TRAKT_REDIRECT_URI` (exact Redirect URI from https://app.trakt.tv/settings/apps; required by Trakt's refresh endpoint), and optional `TRAKT_CLIENT_SECRET`. Never commit `.env`.
  3. `cf auth login` (or set `CLOUDFLARE_API_TOKEN` with Workers KV Storage edit + `CLOUDFLARE_ACCOUNT_ID`).
  4. `bun run build` — automatically reads/refreshes the Trakt token from KV. If KV has no token yet, run `npm run trakt:login` once.
- Cloudflare Workers Builds / CI: the production build environment already has `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `TRAKT_REDIRECT_URI=https://sadman.ca/callback`, and `TRAKT_KV_NAMESPACE_ID` configured (see Workers Builds section below). Do **not** put `TRAKT_ACCESS_TOKEN`/`TRAKT_REFRESH_TOKEN` in env — KV is the single source of truth and is shared across machines/CI.
- `TRAKT_KV_NAMESPACE_ID` / `TRAKT_KV_NAMESPACE_TITLE` are optional overrides; if the id is omitted, the helper discovers the namespace by title via `cf kv namespaces list`.
- Trakt app prerequisites (as of Dec 2026):
  - Link a verified GitHub account to the developer profile at https://developer.trakt.tv/apps — required for creating apps now and for **all** existing apps from **Jan 1, 2027** (otherwise apps become unapproved and logins fail).
  - Reuse an existing Development app if it is visible under My Apps; otherwise create a new Development app and copy its **Client ID** (free app creation is available again with GitHub verification; no VIP needed).
  - Apps created after Oct 1, 2026 have **no Client Secret** by default; the Device Code flow + refresh here do not need one. Only request a Client Secret in the app form if Trakt rejects secret-less refreshes.
  - Set the app's **Redirect URI** (any URI works for Development apps, e.g. `https://sadman.ca` or `http://localhost:1234`) and put the exact same value in `TRAKT_REDIRECT_URI` — Trakt's refresh endpoint requires it.
  - Free accounts can connect a limited number of Community Apps (**2** as of Sep 18, 2026). Check https://app.trakt.tv/settings/apps → Connected Apps; authorizing this app via device login consumes one connection slot (Stremio Scrobbling etc. count too). Revoke unused connections if needed, keeping in mind reconnecting counts as a new authorization.
  - The site's current `TRAKT_CLIENT_ID` still passes API + device-code checks, so verify whether it is already in My Apps before creating another app.
- Troubleshooting `astro check`: if it crashes with `[vite] *** std::terminate() called with no exception` / `The Workers runtime failed to start`, delete the gitignored local runtime state (`.cloudflare/state` and any legacy `.wrangler/`) and rerun. `astro build` does not hit this path.

## Workers Builds (auto-deploy on push to `main`)

Cloudflare Workers Builds is connected to GitHub repo `sadmanca/blogv3`; pushing to `main` triggers a production build + deploy automatically.

- Build config is identified by the Worker tag **`b4d91792bf8a4d578d2eb1cbcaee6450`** (shown as `blogv3` in the dashboard). `cf builds workers get blogv3` 404s — always use the tag.
- Production settings: branch `main`, root `/`, build command `bun run build` (`astro check && astro build`), deploy command **`npx cf deploy --prebuilt`** (updated for Astro 7 / adapter v15), build caching enabled, Node 24.22.1 (matches `.node-version`).
- Build env vars configured: `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `TRAKT_REDIRECT_URI=https://sadman.ca/callback`, `TRAKT_KV_NAMESPACE_ID=dea50d8b767f45db819c1cde8f2526db`, `CLOUDFLARE_ACCOUNT_ID`, `WORKERS_AI_API_TOKEN` (secret; Workers AI Read — used by the SadmanGPT index + related-posts embeddings, same KV namespace as Trakt), and `HARDCOVER_API_TOKEN` (secret; read-only Hardcover token for reading collections — if missing/expired the build falls back to `src/data/hardcover-snapshot.json`); `GOODREADS_URL` was removed. No extra `CLOUDFLARE_API_TOKEN` is needed in build vars: Workers Builds injects its auto-generated build API token (Workers Scripts edit, **Workers KV Storage edit**, R2 edit, Workers Routes edit), which is used by both `cf kv` in the Trakt/SadmanGPT helpers and `npx cf deploy --prebuilt`. Note the Workers Builds token needs Workers KV Storage edit for the SadmanGPT embedding cache (`sadman-gpt-index-v1`) as well; if it lacks it, the build warns and falls back to keyword retrieval without failing.
- Previews are disabled (`previews_enabled: false`); for a preview URL, build locally and run `cf workers versions create --prebuilt --preview-alias <alias> --tag <tag> --message <msg>`.
- Wrangler CLI has no Workers Builds commands and its OAuth token gets a 403 from the Builds API. Use the **`cf` CLI** (`npm i -g cf`, version 1.4.0 installed; separate auth via `cf auth login`):
  - `cf builds workers get b4d91792bf8a4d578d2eb1cbcaee6450` — inspect build settings/env vars
  - `cf builds list --worker b4d91792bf8a4d578d2eb1cbcaee6450` — list builds
  - `cf builds get <build-uuid>` / `cf builds logs <build-uuid>` — status and logs
  - `cf builds retry <build-uuid> --worker b4d91792bf8a4d578d2eb1cbcaee6450` — retry a build with current settings
  - `cf builds workers edit b4d91792bf8a4d578d2eb1cbcaee6450 --production-settings-environment-variables '{\"KEY\":{\"is_secret\":false,\"value\":\"...\"}}'` — update build env vars (in PowerShell escape inner quotes as `\"`; `null` deletes a key)
  - `cf builds workers edit b4d91792bf8a4d578d2eb1cbcaee6450 --production-settings-deploy-command "npx cf deploy --prebuilt"` — update deploy command
- Verify auto-deploy via the GitHub check run **`Workers Builds: blogv3`** on the pushed commit and `cf workers deployments list --worker blogv3` (latest 100% version). Manual fallback: `npm run deploy` or `cf workers deployments create`.
