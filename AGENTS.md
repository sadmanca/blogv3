# AGENTS.md

## Resource usage (CPU / RAM)

This machine is RAM-constrained: 7.37 GB total physical RAM (6 logical cores, AMD Ryzen 5 4500U). Browsers, VS Code, etc. typically leave only ~0.3–1 GB of physical RAM free, though the page file provides commit headroom. Measured in this repo:

- `astro check`: ~115 s, ~560 MB peak Node working set.
- `astro build`: ~90 s, ~990 MB peak Node working set, ~3.6 of 6 cores briefly (avg ~1.2 cores), free physical RAM dipped to ~0.29 GB.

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

- **RAM:** cap Node's V8 heap for builds/installs, e.g. `$env:NODE_OPTIONS='--max-old-space-size=1536'` (`1536` is sensible for this repo; `1024` is fine for lighter commands like `astro check` / `wrangler`). This caps the JS heap, not total process RSS — sample `Get-Process node | Measure-Object WorkingSet64 -Sum` if you need actual usage. Keep heavy commands sequential; never run multiple builds/installs/servers at once. If free physical RAM is critically low (<~300 MB), warn the user before starting a heavy command.
- **CPU:** do **not** cap CPU affinity or thread counts by default. Only add CPU limits (e.g. 2-core affinity, `UV_THREADPOOL_SIZE`/`GOMAXPROCS`) if the user asks or the system is clearly CPU-saturated.
- Avoid `npm run dev` / long-running servers unless asked; prefer `astro build` + a short `wrangler dev` preview, then shut the server down. Re-check memory afterwards.

### Project command notes

- Install: `bun install --frozen-lockfile` (bun is installed and lighter than npm; keep `bun.lock` and `package-lock.json` in sync after dependency changes).
- Check: `node ./node_modules/astro/bin/astro.mjs check` (or `bun run build` for check + build).
- Build: `node ./node_modules/astro/bin/astro.mjs build` → output in `dist/client` + `dist/server`; wrangler picks it up via `.wrangler/deploy/config.json`.
- Cloudflare CLI: this is an existing **Wrangler** project (`wrangler.jsonc` + `@astrojs/cloudflare`), so it stays on Wrangler rather than Cloudflare's newer `cf` CLI (which would require `cf migrate` + `cloudflare.config.ts`). Wrangler 4.177.0 is installed **globally** (`wrangler` on PATH via npm's global prefix) and as a local devDependency (`node_modules/.bin/wrangler`, `^4.177.0`). Use bare `wrangler` directly — no `npm run`, `npx`, or `bunx` needed:
  - `wrangler login` — interactive OAuth login (or set `CLOUDFLARE_API_TOKEN`)
  - `wrangler whoami` — check auth
  - `wrangler dev` — serve the existing build locally (works without auth)
  - `wrangler deploy` — deploy the existing build (needs auth)
  - `wrangler deploy --dry-run` — validate the deployment without auth
  - `npm run preview` / `npm run deploy` (or `npm run wrangler:*`) remain available for build-then-run, and for machines without the global CLI; they use the project-pinned local wrangler.
- `astro check` / `astro build` / `astro dev` perform a content sync that reads the Trakt OAuth token from Cloudflare KV, so they need Cloudflare auth: `wrangler login` locally, or `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` in CI.
- `.env` is gitignored; copy `.env.example` to recreate it. It holds `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `TRAKT_REDIRECT_URI`, optional `TRAKT_CLIENT_SECRET`, and `TRAKT_KV_NAMESPACE_ID`. Goodreads retired RSS feeds in Oct 2026: `src/content.config.ts` tries the RSS loader first, then falls back to `src/data/goodreads-snapshot.json` and `public/goodreads-covers/` (no credentials needed).

## Trakt OAuth & build secrets (Cloudflare KV-backed)

Since Dec 9, 2026, Trakt caps tokenless reads of another user's profile lists (`watched/*`, `ratings/*`, `history`, etc.) to the newest 25 items (`X-Visitor-Depth: 25`). The build sends a Trakt **user OAuth** access token as `Authorization: Bearer ...` to get the full history.

Token state lives in **Cloudflare KV**, not in git and not only on one machine:

- Namespace: `blogv3-build-state` (id `dea50d8b767f45db819c1cde8f2526db`). Key: `trakt-oauth` = JSON `{ access_token, refresh_token, expires_at, ... }`. The namespace id is not a secret, but reading/writing requires Cloudflare auth.
- Shared helper: `scripts/lib/trakt-auth.mjs` (+ `trakt-auth.d.mts`). `src/content.config.ts` calls `getTraktAccessToken()`: it reads KV, refreshes via `POST https://auth.trakt.tv/oauth/token` when the access token is within 24h of expiry, and writes the rotated pair back to KV.
- Trakt access tokens last 7 days; refresh tokens are **single-use** and rotate on every refresh. Calls within a build are single-flight; if a refresh is rejected because another build rotated first, the helper re-reads KV before failing. Avoid concurrent builds on multiple machines.
- One-time (or recovery) login: `npm run trakt:login` (`scripts/trakt-auth.mjs`, device flow). It prints a URL + code to approve at `auth.trakt.tv/activate`, then stores the token pair in KV. Run again only if the refresh token is revoked/invalidated or KV state is missing.
- Fresh clone on any machine:
  1. `git clone` + `bun install --frozen-lockfile`
  2. Copy `.env.example` → `.env`; fill `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `TRAKT_REDIRECT_URI` (exact Redirect URI from https://app.trakt.tv/settings/apps; required by Trakt's refresh endpoint), and optional `TRAKT_CLIENT_SECRET`. Never commit `.env`.
  3. `wrangler login` (or set `CLOUDFLARE_API_TOKEN` with Workers KV Storage edit + `CLOUDFLARE_ACCOUNT_ID`).
  4. `astro build` / `astro check` — automatically reads/refreshes the Trakt token from KV. If KV has no token yet, run `npm run trakt:login` once.
- Cloudflare Workers Builds / CI: set `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `TRAKT_REDIRECT_URI`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` as build env/secrets. Do **not** put `TRAKT_ACCESS_TOKEN`/`TRAKT_REFRESH_TOKEN` in env — KV is the single source of truth and is shared across machines/CI.
- `TRAKT_KV_NAMESPACE_ID` / `TRAKT_KV_NAMESPACE_TITLE` are optional overrides; if the id is omitted, the helper discovers the namespace by title via `wrangler kv namespace list`.
- Trakt app prerequisites (as of Dec 2026):
  - Link a verified GitHub account to the developer profile at https://developer.trakt.tv/apps — required for creating apps now and for **all** existing apps from **Jan 1, 2027** (otherwise apps become unapproved and logins fail).
  - Reuse an existing Development app if it is visible under My Apps; otherwise create a new Development app and copy its **Client ID** (free app creation is available again with GitHub verification; no VIP needed).
  - Apps created after Oct 1, 2026 have **no Client Secret** by default; the Device Code flow + refresh here do not need one. Only request a Client Secret in the app form if Trakt rejects secret-less refreshes.
  - Set the app's **Redirect URI** (any URI works for Development apps, e.g. `https://sadman.ca` or `http://localhost:1234`) and put the exact same value in `TRAKT_REDIRECT_URI` — Trakt's refresh endpoint requires it.
  - Free accounts can connect a limited number of Community Apps (**2** as of Sep 18, 2026). Check https://app.trakt.tv/settings/apps → Connected Apps; authorizing this app via device login consumes one connection slot (Stremio Scrobbling etc. count too). Revoke unused connections if needed, keeping in mind reconnecting counts as a new authorization.
  - The site's current `TRAKT_CLIENT_ID` still passes API + device-code checks, so verify whether it is already in My Apps before creating another app.
- Troubleshooting `astro check`: if it crashes with `[vite] *** std::terminate() called with no exception` / `The Workers runtime failed to start`, delete the gitignored `.wrangler/` directory (stale local miniflare/workerd state from another Wrangler version) and rerun. `astro build` does not hit this path.
