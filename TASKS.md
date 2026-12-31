# Task list

_Last updated: 2026-12-30_

Living checklist for sadman.ca work. Tick items off as they ship and keep short notes on
decisions/blockers. Scope tags: **S** (small), **M** (medium), **L** (large).

## In progress

- [x] **Compact reading “Recent activity”** (commit `1c39934`, deployed + verified live: 6 rows in 2 columns, ~58px rows, section ~226px tall vs the old card grid)
- [x] **Astro integrations** (commit `1c39934`, Workers Build success, deployment `7c36f18a…`, live checks passed)
  - [x] `astro-auto-import@0.6.0` (before `mdx()`): auto-imports the 9 MDX components (`Callout`, `Code`, `CodeToggle`, `GoodreadsGrid`, `TraktGrid`, `Timeline`, `TimelineEntry`, `Marquee`, `RedditPost`); removed 44 manual MDX import lines across 19 posts; live Callout/Timeline/RedditPost/Marquee/GoodreadsGrid render verified.
  - [x] `astro-indexnow@2.3.10`: key file `public/d72f5e4d6efbc450ac22f0b9ed40293b.txt` live (200); scans the 58 HTML routes in `.cloudflare/output/v1/workers/default/assets`; submits only on Workers Builds (`WORKERS_CI=1`/`CI=true`) or locally with `INDEXNOW_ENABLED=true` (`INDEXNOW_DRY_RUN=true` for a no-op plan); `.astro-indexnow-cache.json` committed with 58 hashes (regenerate via a local build/dry plan or hash script when pages change).
  - [x] `astro-dither@0.1.0`: `DitherAurora` masthead banner at the top of the homepage bio card (purple palette matching site accent, 112px mobile / 144px desktop, aria-hidden canvas, reduced-motion supported); live canvas + zero console errors verified.

## Current batch (2026-12-30) — end-of-year features

- [x] **2026 wrap-up posts** — `what-i-read-in-2026` (2 books / 1,076 pages, GoodreadsGrid year=2026) and `what-i-watched-in-2026` (80 movies + 30 shows; 4 Trakt grids: 8 favourite shows, 8 favourite movies, all 30 shows, all 80 movies); 28 posts total; linked from `/reading/`, `/watching/`, `/library/`, `/year/2026/`.
- [x] **Photos upgrades** — added `album` field + `PHOTO_ALBUMS`; album filter chips (All 7, UofT Capstone 4, Gym 2, Portraits 1) with `?album=`; filtered pagination/infinite over the active album; arrow-key/Home/End grid navigation; viewer filmstrip (Ramka ThumbnailGroup/Thumbnail, active thumb scrolled into view), slideshow play/pause (4.5 s), share (Web Share API / clipboard fallback with feedback), download link; server-rendered first-page hidden state + `<noscript>` fallback (photos Lighthouse CLS 0.389 → none, perf 44 → 70); `bun run photos:suggest` helper (`scripts/photos-suggest.mjs`).
- [x] **Stories** — added `books-2024` and `watched-2024` highlights (9 total; 6 committed 2024 posters under `public/stories/watched-2024/`).
- [x] **Arcade** — Game 04 Passport Match (8 pairs/16 cards, moves, mismatch flip-back, best `sadman:arcade:memory:v1`) and Game 05 Sadman Trivia (12 generated questions, 5 random per round, best `sadman:arcade:trivia:v1`); 5 games total.
- [x] **`/library/`** — tabbed Reading/Watching hub (`role=tablist`, ←/→ keys, `?tab=watching` deep link), stats cards, recent covers (6 each), top-rated lists; linked from More dropdown, footer, 404, command palette, reading/watching pages.
- [x] **`/year/[year]/`** — Year in Review pages for every year with data (2012, 2014–2016, 2019–2026): totals, ratings, highest-rated lists, year-filtered GoodreadsGrid/TraktGrid, writing list with word counts, year switcher, and links to that year's posts.
- [x] **`/now/` + homepage NowStrip** — latest finished book, 4 recent screen titles, 3 photos, latest 3 posts; Now strip links to `/now/`; linked from More dropdown, footer, 404, command palette.
- [x] **`/stats/` expansion** — pages per year, book rating distribution, titles watched per year (movies/shows stacked), screen rating distribution, most active month, active months, longest monthly streak.
- [x] **Structured data / AI / a11y / API** — WebSite+Person JSON-LD (`head.astro`), BlogPosting JSON-LD (`post-head.astro`), BreadcrumbList JSON-LD + home-link aria-label (`breadcrumbs.astro`), `/llms.txt`, robots.txt AI crawler policy, skip link, `/api/photos.json` + `/api/stories.json` with CORS/cache headers and API docs entries (28 posts, 5 endpoints), `/llms.txt` cache header.
- [x] **Docs & changelog** — changelog entry, AGENTS.md updated, TASKS.md updated.
- [x] **Local verification** — `astro check` 0 errors (19 hints), `astro build` success, Puppeteer suite 134/134 passed (library, year pages, now, stats, 2026 posts, stories, arcade memory/trivia, photos albums/viewer/slideshow/share/download, mobile overflow, skip link, JSON-LD, APIs, llms/robots, ClientRouter roundtrip, zero console errors).
- [x] **Lighthouse (local preview)** — home/photos/library/year-2026: Accessibility 100, Best Practices 100, SEO 100 (performance 67/70/77/65 local preview); fixed story ring accessible-name mismatch, footer/seasonal touch targets, breadcrumb link name, photos CLS.
- [x] **Preview version** — uploaded prebuilt version `899b0163-59e3-4a01-a6eb-058b70a5f525` (preview alias `batch-2026-12-30` → `https://batch-2026-12-30-blogv3.sadmanca.workers.dev`, verified 200 on library/year/photos/api/stories/llms/new key file; old key 404).
- [x] **Deploy (first push)** — commit `91399e4` pushed to `main`; Workers Build `2c625f0c-611c-4ce1-a088-60a2276c2555` succeeded; deployment `80fa226c-b370-4298-aab6-307933f0ddff` (version `27a1a5e7-a611-4794-af3d-df6ba4bb1a8c`) live.
- [x] **IndexNow key rotation** — new key `1bda5f1b1b6f8494b5fddfd15061e691` and `public/1bda5f1b1b6f8494b5fddfd15061e691.txt` (old key file removed); build that deployed the key ran with `.indexnow-paused` (no submission); verified `https://sadman.ca/1bda5f1b1b6f8494b5fddfd15061e691.txt` live (200, exact key); local `INDEXNOW_ENABLED=true` build submitted 83 changed URLs in 1 batch → `IndexNow submission complete`; `.astro-indexnow-cache.json` regenerated (83 entries); `.indexnow-paused` removed; `src/data/last-modified-snapshot.json` refreshed for the 2 new 2026 posts (`91399e4`).
- [x] **CI cache cleanup** — first CI deploy still served the retired old key file because the Workers Builds cache restored a stale `public/` copy; `clean-build-output` now explicitly removes the retired key file from `public/` at setup and from `output/.../assets` at done (documented in AGENTS.md).
- [x] **Live verification (first deployment)** — 53/55 checks passed via Puppeteer+HTTP (2 failures were test-script assumptions: key file length threshold + old key still live due to CI cache; both fixed); library tabs/keyboard, year pages, now, stats charts, 2026 posts, stories (9 rings + watched-2024), arcade memory 8/8 + trivia 5/5, photos albums/filmstrip/download/mobile, skip link, JSON-LD, APIs (counts/CORS/cache/ETag), llms/robots/new key file, ClientRouter roundtrip, zero console errors.
- [x] **Final push + live verification** — commit `9b54f69` (cache + snapshot + `.indexnow-paused` removal + CI cache cleanup + docs); Workers Build `bd44df6c-fde0-478e-87f8-033b1403bcb6` success; deployment `00d73d89-8748-493d-b9c2-cdaa5325b435` (version `6e066c2a-c429-4d2c-80f3-8fa99a335baf`); live Puppeteer+HTTP suite 55/55 passed (library tabs/keyboard, year 2026/2024, now, stats charts, 2026 posts + last-updated footers, 9 stories incl. watched-2024, arcade memory/trivia, photos albums/filmstrip/download/mobile, skip link, JSON-LD, APIs counts/CORS/ETag/cache, llms/robots/new key file, old key 404, ClientRouter roundtrip, zero console errors).

## Current batch (2026-12-31) — Dock-style grid hover

- [x] **Dock-style magnify for book/poster grids** — fixed hovered covers being clipped/zoomed in place (`.grid-card` `content-visibility: auto` added paint containment; old `group-hover:scale-130` was clipped).
  - New `src/scripts/controllers/dock-grid.ts` controller (registered in `controllers/index.ts`): pointer-tracked row magnification on fine-pointer devices, rAF-throttled; the hit-tested card under the cursor (or nearest card in the 8px gap, via row geometry fallback) gets full 1.3× lift + shadow + dynamic z-index — the enlarged cover's wings stay main and moving onto a neighbour switches main — while neighbours only get a subtle distance nudge capped at +6% (typ. 1–4%, no shadow) within 150 px; resets on leave/scroll/resize, `data-dock-ready` flag.
  - CSS in `src/styles/global.css`: removed `.grid-card` content-visibility/contain, added `.dock-grid` room (`padding-top: 2.5rem; margin-top: -1rem` under hover+fine pointer+no reduced motion), `.dock-media` transform/transition/shadow, progressive pre-JS hover fallback, reduced-motion disable.
  - Applied to `GoodreadsGrid`, `TraktGrid` (source/year/challenge grids) and `/watching/` `.media-grid` (via `data-dock-grid` / `data-dock-media`); click MediumZoom + year/library filters still work.
  - Local verification (refined hover): `astro check` 0 errors (19 hints), build success; Puppeteer dock suite 34/34 passed (scale/neighbor falloff, near-edge + enlarged-wing hover keeps main full & neighbour subtle, moving onto neighbour switches main, row isolation, clip/overflow checks, gap hover, filter re-measure, MediumZoom, mobile/no-hover, reduced motion, watching library, zero console errors); existing regression suite 134/134 passed; Lighthouse on `/reading/` + `/watching/` Accessibility/Best Practices/SEO 100 (filter-count contrast also fixed; perf 57/41 local).
  - [x] Deployed + verified: commit `2e4acfb`, Workers Build `58085073-0c00-491a-a19a-0d6ead051ae0` success, deployment `011cce4f-a11b-4762-8f6b-67a38c4bc749` (version `c4e064a6-545c-414d-8ec9-02dceaea4d35`); live dock verification 17/17 passed on `/reading/`, `/blog/what-i-watched-in-2026/` (4 grids) and `/watching/` (555 cards) with zero console errors; IndexNow local enabled build submitted 83 changed URLs → submission complete; `.astro-indexnow-cache.json` refreshed + committed.
  - [x] Hover refinement (only the hovered cover fully magnifies, neighbours subtle): commit `0a9ea22` — hit-tested card is authoritative for `main` (enlarged cover wings keep main; moving onto a neighbour switches main; row geometry fallback only for gaps), neighbour nudge capped +6% / 150 px radius; `astro check` 0 errors (19 hints), build success; dock suite 34/34, regression 134/134. Workers Build `26c06c2e-9c93-4fb8-8117-43a39ac6bdee` success; deployment `8d1a07ea-d458-4d15-885f-7128536c5d4d` (version `ffe31cf5-e149-43be-8240-d858101d396a`); live dock verification 17/17 passed (two consecutive runs) with zero console errors; IndexNow local enabled build submitted 83 changed URLs → submission complete; `.astro-indexnow-cache.json` refreshed + committed.

## Current batch (shipped)

- [x] **Reading data migration: Goodreads → Hardcover** — commit `c052ca2`, Workers Build success, deployment `4f9ddccf…` at 100%
  - [x] Hardcover API helper + sync script (`scripts/lib/hardcover.mjs`, `scripts/hardcover-sync.mjs`, `bun run hardcover:sync`)
  - [x] Mirror covers to `public/hardcover-covers/` (200×300) + `public/hardcover-covers-large/` (420×630)
  - [x] Snapshot + content collections: `hardcover_read_books`, `hardcover_activity`, live fetch with snapshot fallback
  - [x] `/reading/` links → `https://hardcover.app/@sadmanca`; Hardcover activity feed
  - [x] 2024/2025 reading post grids + zoom use Hardcover data/covers
  - [x] Cleanup: remove Goodreads snapshot/covers/components/deps, update `_headers`, `.env.example`, `AGENTS.md`
  - [x] Production env: `HARDCOVER_API_TOKEN` secret added to Workers Builds; `GOODREADS_URL` removed
  - [x] Deploy + verify live (135 books, live Hardcover fetch, filters, zoom, stories covers, guestbook intact)
- [x] **Reading page UX/looks/info upgrade** (shipped with the Hardcover batch)
  - [x] Hero with profile + year-in-books links
  - [x] Stats row (books, pages, average rating, top author)
  - [x] Recent activity grid (latest event per book, 6 cards)
  - [x] Full-width library with year filter chips + existing zoom
  - [x] Deploy + verify live (desktop + mobile)

## Open follow-ups

- [ ] **Follow-up data fixes on Hardcover** (user action, then `bun run hardcover:sync` + push)
  - Mark as **Read** (and add ratings/dates) on Hardcover:
    - _There Is No Antimemetics Division_ (qntm) — Goodreads 2★, 2024-09-23 (currently Want to Read)
    - _Stories of Your Life and Others_ (Ted Chiang) — Goodreads 2★, 2024-04-21 (currently Want to Read)
    - _Flowers for Algernon_ (Daniel Keyes) — Goodreads 5★, 2017-02-04 (currently Want to Read)
  - Optional minor date mismatches from the import (not blocking): All Systems Red (1 day), The Three-Body Problem (5 days), Invincible Compendium Vol. 2 (duplicate Goodreads reads vs single Hardcover date).
  - Note: `/blog/what-i-read-in-2024/` currently shows 44 books in the year grid (60 cover cards total) vs 45 on Goodreads because two of the three books above are 2024 reads; after fixing + resyncing it will show 46 (includes one Hardcover-only 2024 read).

## Current batch (shipped 2026-12-30)

- [x] **Stories — Instagram-style interactions** (commit `268c247`, Workers Build `22fdb1b3`, deployment `43156eb0…`; verified locally desktop + mobile touch and live: tap zones, hold/pause, swipe stories, auto-advance, close, mobile touch swipe + pull-to-close)
  - Tap/click right side of the story advances to the next slide (continues into the next story at the last slide); tap/click left side rewinds (previous story from slide 1); hold (~380 ms) pauses progress + video and resumes without advancing.
  - Horizontal pointer drag (mouse + touch) follows the finger and switches to the next/previous story past ~20% width or flick velocity; rubber-bands on the first story, closes on swipe-left at the last story. Desktop side arrows switch stories; ←/→ step slides and ↑/↓/PageUp/PageDown jump stories; Esc/pull-down/outside click/close still work (Ramka `Stage` `morphRef` restores pull-to-dismiss).
  - Story transitions animate 170 ms out + 270 ms in (reduced-motion skips animation), slide changes use a reveal animation; HUD shows story position (`2/7`), highlight title, progress segments, caption and last-slide CTA. `onOpenStory` syncs `?s=` + seen state on every story switch; tray rings now use cover photos (`getStoryCover`).
- [x] **`/photos/` — photo gallery page** (`src/pages/photos.astro`, `src/data/photos.ts`, `src/styles/photos.css`, `src/scripts/controllers/photos.ts`, `src/scripts/photos-viewer.tsx`)
  - Curated 7-photo gallery (ECE Capstone Design Fair photos credited to Matthew Tierney / UofT ECE, gym + selfie, portrait) with captions, location/date, credits and post links; Ramka lightbox viewer (native swipe, zoom buttons/pinch/double-click, arrow-key nav, counter, caption chrome, pull-to-close, shareable `?p=` deep links).
  - Toolbar toggles for **layout** (Masonry / Timeline; persisted in localStorage + `?view=`) and **loading** (Infinite / Pages; 3 per batch/page, persisted + `?load=`/`?page=`).
  - Masonry: CSS-columns fallback, JS upgrades to grid row-span masonry so appended batches pack into the shortest column without shifting existing tiles; ResizeObserver/resize re-layout; no overlap verified. Timeline: year groups (Hello, 2025, 2024, 2023, 2019) on a rail with dots + media/text cards; empty groups hide under filtering.
  - Infinite scroll: IntersectionObserver sentinel + 120 px prefetch + "Load more photos" fallback + status text + reveal animation. Pages mode: Prev/Next + numbered page buttons, `Page N of M`, scroll-to-top, page-aware URL, deep links (`?view=timeline&load=pages&page=2`). Links added to More dropdown, footer, command palette (`>photos`), 404, and `/stories/` cross-link.
  - Live verified on deployment `43156eb0…`: masonry grid spans/columns, timeline groups (Hello/2025/2024/2023/2019), pages 1–3 filtering, viewer deep link + keyboard nav, mobile layout, and Ramka lightbox touch swipe/zoom/pull-to-close; existing API headers still intact.
- [x] **`/stats/` — “By the numbers”** — build-time dashboard, pure static SVG charts (writing-by-year bars, month×year heatmap, year table, reading + screen panels, tag bars, guestbook passport panel), zero page JS; linked from footer, More dropdown, 404, command palette, `/api/`.
- [x] **`/watching/` — public media library** — Trakt movies + shows library with stats row, static ratings-distribution bars (movies vs shows), top-rated movie/show lists, client filters by type/rating/decade, TMDB posters with `zoom-image` + `data-zoom-hires`; `/media` redirects here.
- [x] **Guestbook passport map** — coarse ISO alpha-2 `country` stored from Cloudflare edge headers (`request.cf.country` / `cf-ipcountry`; no IP stored, no prompt) on new entries; stats count distinct countries; dotted world map rendered from committed `src/data/world-map.json` (3,716 land dots, 250 country pins), country flag/name chips, “Stamps from N countries”; admin CLI `country <id> <CC|none>`; entry cards show flag next to Home port.
- [x] **`/changelog/` + `/colophon/`** — curated What’s new timeline (`src/data/changelog.ts`) and stack/typography/credits colophon.
- [x] **Public JSON API + docs** — `/api/posts.json`, `/api/reading.json`, `/api/watching.json` (build-time generated) + `/api/` docs page; CORS (`Access-Control-Allow-Origin: *`, exposes `ETag, Last-Modified`) and 1h cache + 24h SWR in `public/_headers`.
- [x] **Guestbook memories** — “A year ago in the guestbook…” card (`[data-gb-memory]`), deterministic per-day pick among entries ≥365 days old, stamp + excerpt + permalink, friendly empty state until entries age.
- [x] **Seasonal / easter-egg touches (opt-in)** — `src/data/seasonal-themes.ts` (~96 special-date themes: fixed dates, spans, nth weekdays, Easter computus, day-of-year, lunar tables 2026–2030, site-iversary Aug 17, optional personal birthday; 4 ambient seasons; priority-based conflict resolution), `src/scripts/controllers/seasonal.ts`, `src/styles/seasonal.css`; localStorage `sadman:seasonal:v1` default off; footer toggle + `/seasonal/` page with next-year calendar; tints logo dot, homepage masthead `[data-seasonal-masthead]` badge, CSS particle overlays (static under reduced motion); Konami code listener → `sadman:konami`, confetti, toast linking to `/arcade/?konami=1`. Data researched from public holiday calendars/lunar tables via temporary `.cache/worldmap-tools` (`date-holidays`) — no new project deps.
- [x] **Tiny finishing touches** — OpenSearch XML (`public/opensearch.xml` + `<link rel="search">`), `/search/` landing that auto-opens the palette with `?q=`, `public/.well-known/security.txt`, `public/humans.txt`, improved `/404` (search, random post, latest 3, quick links incl. Stats + Arcade), post-footer “Last updated … · View source · Suggest changes on GitHub” via `scripts/last-modified.mjs` → `src/generated/last-modified.json`.
- [x] **Slightly-hidden mini games** — `/arcade/` with zero-dep vanilla games (Book Spine Stack canvas stacker, Post Guess hangman on post titles, Typing Sprint on post descriptions), localStorage bests/streaks, copy-score buttons, keyboard + touch controls, reduced-motion aware; entry points footer, 404, ⌘K `>arcade` / “Play mini games”, More dropdown, Konami code secret `?konami=1`.
- [x] Verified locally: `astro check` + `astro build`, Puppeteer/API suite (watching filters, stats zero-JS, API shapes/CORS headers, post edit links, 404, search `?q=`, seasonal toggle/masthead/Konami, all 3 arcade games, guestbook memory + map + country header) and screenshots.
- [x] Shipped: commit `ebfba2a`, Workers Build `53b51428` success; cache-busted live checks passed for API `ETag` / 304, `/watching/` filters (555 cards), `/stats/` zero page JS, `/changelog/` `/colophon/` `/api/`, post edit links, `/404`, `/search/?q=`, seasonal toggle + masthead, Konami, all 3 arcade games, guestbook intact (`welcome01` only, 0 countries) with map + memories empty state. IndexNow cache regenerated (66 pages).
- [x] Workers Builds `_headers` gotcha fixed: the CI build cache restored a stale `public/_headers`, silently dropping the new API CORS/cache rules from CI-deployed versions. `scripts/build-headers.mjs` is now the canonical `_headers` source and the `clean-build-output` integration writes it into `.cloudflare/output/.../assets/_headers` in `astro:build:done` (verified live on CI deploy `1edb87e9…`: CORS `*`, expose `ETag`, `max-age=3600, stale-while-revalidate=86400`).
- [x] Shallow-clone date fix: Workers Builds clones shallowly, so post commit dates were missing in CI. `scripts/last-modified.mjs` auto-refreshes committed `src/data/last-modified-snapshot.json` on full clones and falls back to it on shallow builds so the live post footer keeps "Last updated …".
- [x] Final Workers Builds deploy `0a51a61f…` (version `f5cf9acb…`, commit `45342e0`) — full cache-busted live verification passed (API CORS/`ETag`/304/cache-control, watching, stats, changelog/colophon/api, post footer with "Last updated", 404, search, seasonal, Konami, arcade, guestbook map/memories intact).

## Queued posts

- [x] **“What I read in 2026”** — shipped 2026-12-30 (`src/content/blog/2026-12-30-what-i-read-in-2026/index.mdx`): 2 books / 1,076 pages, `GoodreadsGrid filterYear={2026}`, linked from `/reading/`, `/library/`, `/year/2026/`, `/changelog/`.
- [x] **“What I watched in 2026”** — shipped 2026-12-30 (`src/content/blog/2026-12-30-what-i-watched-in-2026/index.mdx`): 30 shows + 80 movies, four `TraktGrid` sections, linked from `/watching/`, `/library/`, `/year/2026/`, `/changelog/`.

## Mini games / Easter eggs — possible future additions

- [x] Passport Match (8 country-stamp pairs) and Sadman Trivia (5 questions from blog/reading metadata) — shipped as `/arcade/` Games 04 & 05 on 2026-12-30.

## Earlier brainstorm ideas (not yet scheduled)

- [ ] Quote / highlight story cards (select text in a post → Satori 1080×1920 shareable card)
- [ ] Series & collections (Software Showcase, Blaugust 2025, UofT guides → ordered navigation + series pages)
- [x] Reading / watching stats dashboard + annual “Year in Review” pages — expanded `/stats/` plus `/year/<year>/` pages shipped 2026-12-30 (year stories could still be added later).
- [ ] “Ask about this post” / inline SadmanGPT (selection explain/summarize using current article as priority context)
- [ ] Semantic ⌘K search (natural-language mode backed by the embedding index)
- [ ] Bluesky comments + lightweight reactions on posts
- [ ] “Read later” queue (localStorage + header badge + `/read-later/`), offline post caching in service worker, “On this day” resurfacing
- [ ] Authoring/preview workflow: Cloudflare preview versions (`cf workers versions create --prebuilt --preview-alias …`) + optional “updated on” changelog per post
- [ ] Micro-posts / notes garden (lightweight `notes` collection, own feed, combined homepage stream)

## Completed

- [x] **SadmanGPT** v1 (`/sadman-gpt/`), streaming SSE API, RAG index, conversation history, command palette/header links
- [x] Build-time integrations: OG cards (Satori/Resvg), JSON Feed + RSS full content + XSL, link previews, related posts, search index
- [x] Reading progress ring/resume + continue-reading cards; search command palette + quick commands + random post
- [x] Guestbook visitor passport (`/guestbook/`, `/guestbook/yearbook/`, reactions, feeds, moderation CLI, `welcome01` seeded)
- [x] Stories feature (`/stories/` + homepage tray, 7 curated Ramka highlights, auto-advance, hold-pause, video slide, deep links, seen state)
- [x] Grid zoom fix (Goodreads/Trakt cover hi-res MediumZoom, `data-zoom-hires`, restored sources)
- [x] SadmanGPT UX polish (compact source chips, streaming cursor fix, retry, jump-to-latest, touch controls)
- [x] Hardcover reading data migration + `/reading/` page redesign (commit `c052ca2`, deployed + verified live; follow-up data fixes tracked above)
