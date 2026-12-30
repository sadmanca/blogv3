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

## New pages & mini-apps (queued)

- [ ] **`/stats` — “sadman.ca by the numbers”** (S/M)
  - Auto-generate from build data: posts + words + reading time by year (writing heatmap), books read, movies/shows watched, tags, guestbook signatures, Stories count.
  - Pure static SVG charts, zero client JS. On-brand for someone who builds dashboards; doubles as the data source for annual “What I read/watched” posts.
- [ ] **`/media` or `/watching` — public media library** (M)
  - Reading has a page, Trakt data only appears inside two posts. Add a browseable movies/shows library with filters (year, type, rating), ratings distribution, and top-rated lists.
  - Could merge reading + watching into one `/library` page with tabs, plus an auto-generated yearly wrap-up.
- [ ] **Guestbook passport map** (M)
  - Guestbook is already a passport: add coarse country/region to new entries using Cloudflare edge headers (no IP stored, no geolocation prompt) and render a dotted world map of “stamps from N countries”.
  - Extends existing KV schema, admin CLI, and stats.
- [ ] **`/changelog` + `/colophon`** (S)
  - Hand-curated “What’s new on sadman.ca” page (new features, design updates, new sections) and a colophon page describing the stack.
  - Common on personal dev sites, shows the craft behind the site, gives a place to document the guestbook/SadmanGPT/stories work.
- [ ] **Public JSON API + docs page** (S/M)
  - `/api/posts.json`, `/api/reading.json`, `/api/watching.json` with CORS, caching, and ETag; document on an `/api` page.
  - Data is already generated at build time — expose it for other people’s projects.
- [ ] **Guestbook memories** (S)
  - “A year ago in the guestbook…” card on `/guestbook/` or the homepage showing a random older signature/stamp (from KV entries with `createdAt` older than a year; deterministic-or-random pick with a “read more stamps” link). Cheap, charming, surfaces history. Could also feed an “On this day” card later.
- [ ] **Seasonal / easter-egg touches** (S/M, expandable)
  - Small **opt-in** seasonal flourishes around the existing `StarSprite` / theme system, Google-doodle-style: New Year star burst, birthday banner, Konami-code mini page, etc. Goal: as many different holidays/days/themes/small touches as possible without hurting readability/perf (respect `prefers-reduced-motion`, toggle in footer/More or theme menu, localStorage preference).
  - Data options to evaluate:
    - `date-holidays` npm package (offline, hundreds of countries/regions, public holidays + observances; good for build-time dataset)
    - Nager.Date (`https://date.nager.at/api/v3/PublicHolidays/{year}/{countryCode}`, free, no key, ~100+ countries) for public holidays
    - Calendarific (keyed API, 230+ countries + observances) if we want a hosted source
    - Wikipedia lists (`List of multinational festivals and observances`, `List of minor secular observances`, `UN observance days`) and fun-day sources (daysoftheyear.com / nationaldaycalendar.com) for quirky micro-holidays and internet days
    - Lunar/movable feasts (Eid, Diwali, Lunar New Year, Easter, Thanksgiving, etc.) need computed dates or a small generated table per year.
  - Implementation sketch: `src/data/seasonal-themes.ts` registry of date rules + theme key + tiny visual touch (e.g., star sparkle overlay on logo/masthead, snow dots, confetti burst, colored accent, birthday banner for Sadman’s birthday, pride/awareness palettes, Konami listener → hidden mini page). Prefer 5–10 high-delight touches first, then expand calendar (e.g., monthly/fun days), with a `/seasonal` or settings toggle.
- [ ] **Tiny finishing touches** (S each)
  - [ ] OpenSearch XML for browser site-search
  - [ ] `/.well-known/security.txt`
  - [ ] `humans.txt`
  - [ ] Review `/404` page — make sure it has search/random-post suggestions (improve if missing)
  - [ ] **Post footer “Edit on GitHub / Suggest changes” + last commit** (S) — repo is public, so add a post-footer ink/source path link (`src/content/blog/<dir>/index.mdx` on `github.com/sadmanca/blogv3`, edit URL) and optionally the last commit/date that touched the post. Low effort, invites corrections, demonstrates open source.

## Mini games / Easter eggs (queued)

- [ ] **Slightly-hidden mini games for readers** (M)
  - Goal: fun, tiny, fast, mobile/keyboard friendly, no external deps, respects reduced-motion; should feel like Easter eggs — discoverable off to the side, not in the main nav and not totally buried.
  - Entry points to consider: a tiny “Arcade” / pixel/joystick link in the footer or More dropdown, a secret command in the ⌘K palette (e.g. `>play`), a hidden trigger (logo clicks / Konami code), and a link from the 404 page; a `/arcade/` or `/play/` page collecting them.
  - Candidate games (pick 2–3 small ones first):
    - **Book Spine Stack** — stack falling book covers from the reading library without toppling; score + localStorage best.
    - **Post Guess / Headline Hangman** — guess a post title or tag from masked letters; pulls from build-time post data.
    - **Guestbook Passport Memory** — match visitor stamps/flags pairs.
    - **Typing Sprint** — type a sentence from a favourite post, WPM/accuracy score.
    - **Sadman trivia** — 5-question quiz generated from post metadata/tags.
  - Nice details: high-score stored in localStorage, no sign-in, subtle site theming (warm reading palette), accessible controls, share/copy score button.

## Earlier brainstorm ideas (not yet scheduled)

- [ ] Quote / highlight story cards (select text in a post → Satori 1080×1920 shareable card)
- [ ] Series & collections (Software Showcase, Blaugust 2025, UofT guides → ordered navigation + series pages)
- [ ] Reading / watching stats dashboard (partially covered by `/stats` above) + annual “Year in Review” page/story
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
