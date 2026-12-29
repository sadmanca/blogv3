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
- `.env` is gitignored; copy `.env.example` to recreate it. It holds `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `TRAKT_REDIRECT_URI`, optional `TRAKT_CLIENT_SECRET`, and `TRAKT_KV_NAMESPACE_ID`. Goodreads retired RSS feeds in Oct 2026: `src/content.config.ts` tries the RSS loader first, then falls back to `src/data/goodreads-snapshot.json` and `public/goodreads-covers/` (no credentials needed).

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
- Build env vars configured: `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `TRAKT_REDIRECT_URI=https://sadman.ca/callback`, `TRAKT_KV_NAMESPACE_ID=dea50d8b767f45db819c1cde8f2526db` (`GOODREADS_URL` is legacy/unused). No extra `CLOUDFLARE_API_TOKEN` is needed in build vars: Workers Builds injects its auto-generated build API token (Workers Scripts edit, **Workers KV Storage edit**, R2 edit, Workers Routes edit), which is used by both `cf kv` in the Trakt helper and `npx cf deploy --prebuilt`.
- Previews are disabled (`previews_enabled: false`); for a preview URL, build locally and run `cf workers versions create --prebuilt --preview-alias <alias> --tag <tag> --message <msg>`.
- Wrangler CLI has no Workers Builds commands and its OAuth token gets a 403 from the Builds API. Use the **`cf` CLI** (`npm i -g cf`, version 1.4.0 installed; separate auth via `cf auth login`):
  - `cf builds workers get b4d91792bf8a4d578d2eb1cbcaee6450` — inspect build settings/env vars
  - `cf builds list --worker b4d91792bf8a4d578d2eb1cbcaee6450` — list builds
  - `cf builds get <build-uuid>` / `cf builds logs <build-uuid>` — status and logs
  - `cf builds retry <build-uuid> --worker b4d91792bf8a4d578d2eb1cbcaee6450` — retry a build with current settings
  - `cf builds workers edit b4d91792bf8a4d578d2eb1cbcaee6450 --production-settings-environment-variables '{\"KEY\":{\"is_secret\":false,\"value\":\"...\"}}'` — update build env vars (in PowerShell escape inner quotes as `\"`; `null` deletes a key)
  - `cf builds workers edit b4d91792bf8a4d578d2eb1cbcaee6450 --production-settings-deploy-command "npx cf deploy --prebuilt"` — update deploy command
- Verify auto-deploy via the GitHub check run **`Workers Builds: blogv3`** on the pushed commit and `cf workers deployments list --worker blogv3` (latest 100% version). Manual fallback: `npm run deploy` or `cf workers deployments create`.
