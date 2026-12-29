import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const TRAKT_TOKEN_KEY = 'trakt-oauth'
export const DEFAULT_KV_NAMESPACE_TITLE = 'blogv3-build-state'

const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
)
const TOKEN_REFRESH_MARGIN_MS = 24 * 60 * 60 * 1000
const TRAKT_TOKEN_URL = 'https://auth.trakt.tv/oauth/token'
const TRAKT_USER_AGENT = 'blogv3/1.0.0'

const namespaceIdCache = new Map()
let cachedToken = null
let tokenInFlight = null

function stripAnsi(text) {
  return text.replace(/\u001b\[[0-9;]*m/g, '')
}

function cfCommand() {
  const localCf = path.join(PROJECT_ROOT, 'node_modules', 'cf', 'bin', 'cf')
  if (fs.existsSync(localCf)) {
    return { command: process.execPath, args: [localCf] }
  }
  return {
    command: process.platform === 'win32' ? 'cf.cmd' : 'cf',
    args: [],
  }
}

function runCf(args) {
  const { command, args: prefixArgs } = cfCommand()
  return new Promise((resolve) => {
    execFile(
      command,
      [...prefixArgs, ...args],
      {
        cwd: PROJECT_ROOT,
        env: {
          ...process.env,
          NO_COLOR: '1',
          FORCE_COLOR: '0',
        },
        windowsHide: true,
        timeout: 60_000,
        maxBuffer: 10 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          code: error?.code ?? 0,
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? ''),
        })
      },
    )
  })
}

/** Load `.env` from the project root without overriding existing process env vars. */
export function loadDotEnv(filePath = path.join(PROJECT_ROOT, '.env')) {
  if (!fs.existsSync(filePath)) return
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

/**
 * Resolve the KV namespace id from an explicit id, or discover it by title from
 * the Cloudflare account the Cloudflare CLI (`cf`) is authenticated against.
 */
export async function resolveKvNamespaceId(config = {}) {
  if (config.namespaceId) return config.namespaceId

  const title = config.namespaceTitle || DEFAULT_KV_NAMESPACE_TITLE
  if (namespaceIdCache.has(title)) return namespaceIdCache.get(title)

  const res = await runCf(['kv', 'namespaces', 'list'])
  if (!res.ok) {
    const details = stripAnsi(`${res.stderr}\n${res.stdout}`).trim().slice(0, 600)
    throw new Error(
      `Could not list Cloudflare KV namespaces. Authenticate the Cloudflare CLI first (\`cf auth login\`, or set CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID).\n${details}`,
    )
  }

  let namespaces
  try {
    const start = res.stdout.indexOf('[')
    const end = res.stdout.lastIndexOf(']')
    namespaces = JSON.parse(res.stdout.slice(start, end + 1))
  } catch {
    throw new Error(
      `Unexpected output from \`cf kv namespaces list\`: ${stripAnsi(res.stdout).slice(0, 300)}`,
    )
  }

  const match = namespaces.find((ns) => ns.title === title)
  if (!match) {
    throw new Error(
      `Cloudflare KV namespace "${title}" was not found. Create it with: cf kv namespaces create ${title}`,
    )
  }

  namespaceIdCache.set(title, match.id)
  return match.id
}

/** Read and parse a JSON value from the shared build-state KV namespace. */
export async function readKvJson(key, config = {}) {
  const namespaceId = await resolveKvNamespaceId(config)
  const res = await runCf([
    'kv',
    'keys',
    'get',
    key,
    '--namespace-id',
    namespaceId,
    '--text',
  ])

  if (res.ok) {
    const raw = res.stdout.trim()
    if (!raw) return null
    try {
      return JSON.parse(raw)
    } catch (error) {
      throw new Error(`Cloudflare KV key "${key}" is not valid JSON (${error.message}).`)
    }
  }

  const details = stripAnsi(`${res.stderr}\n${res.stdout}`).trim()
  if (/404|not found/i.test(details)) return null

  const title = config.namespaceTitle || DEFAULT_KV_NAMESPACE_TITLE
  throw new Error(
    `Could not read key "${key}" from Cloudflare KV namespace "${title}".\n${details.slice(0, 600)}`,
  )
}

/** Write a JSON value to the shared build-state KV namespace. */
export async function writeKvJson(key, value, config = {}) {
  const namespaceId = await resolveKvNamespaceId(config)
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blogv3-kv-'))
  const tempPath = path.join(tempDir, 'value.json')
  try {
    fs.writeFileSync(tempPath, JSON.stringify(value), 'utf8')
    const res = await runCf([
      'kv',
      'keys',
      'put',
      key,
      '--namespace-id',
      namespaceId,
      '--file',
      tempPath,
    ])
    if (!res.ok) {
      const details = stripAnsi(`${res.stderr}\n${res.stdout}`).trim()
      const title = config.namespaceTitle || DEFAULT_KV_NAMESPACE_TITLE
      throw new Error(
        `Could not write key "${key}" to Cloudflare KV namespace "${title}".\n${details.slice(0, 600)}`,
      )
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

export async function readTraktTokenState(config = {}) {
  const namespaceId = await resolveKvNamespaceId(config)
  const res = await runCf([
    'kv',
    'keys',
    'get',
    TRAKT_TOKEN_KEY,
    '--namespace-id',
    namespaceId,
    '--text',
  ])

  if (res.ok) {
    const raw = res.stdout.trim()
    if (!raw) return null
    let state
    try {
      state = JSON.parse(raw)
    } catch (error) {
      throw new Error(
        `Trakt token in Cloudflare KV is not valid JSON (${error.message}). Run \`npm run trakt:login\` to replace it.`,
      )
    }
    if (
      !state ||
      typeof state.access_token !== 'string' ||
      typeof state.refresh_token !== 'string'
    ) {
      throw new Error(
        'Trakt token in Cloudflare KV is malformed. Run `npm run trakt:login` to replace it.',
      )
    }
    return state
  }

  const details = stripAnsi(`${res.stderr}\n${res.stdout}`).trim()
  if (/404|not found/i.test(details)) return null

  const title = config.namespaceTitle || DEFAULT_KV_NAMESPACE_TITLE
  throw new Error(
    `Could not read the Trakt token from Cloudflare KV namespace "${title}". Authenticate the Cloudflare CLI (\`cf auth login\`, or set CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID) and try again.\n${details.slice(0, 600)}`,
  )
}

export async function writeTraktTokenState(config, state) {
  const namespaceId = await resolveKvNamespaceId(config)
  const res = await runCf([
    'kv',
    'keys',
    'put',
    TRAKT_TOKEN_KEY,
    '--namespace-id',
    namespaceId,
    '--body',
    JSON.stringify(state),
  ])
  if (!res.ok) {
    const details = stripAnsi(`${res.stderr}\n${res.stdout}`).trim()
    const title = config.namespaceTitle || DEFAULT_KV_NAMESPACE_TITLE
    throw new Error(
      `Could not write the Trakt token to Cloudflare KV namespace "${title}".\n${details.slice(0, 600)}`,
    )
  }
  cachedToken = null
}

export function normalizeTokenResponse(data) {
  if (!data?.access_token || !data?.refresh_token) {
    throw new Error(
      'Trakt token response did not include both access_token and refresh_token.',
    )
  }
  const expiresIn =
    Number(data.expires_in) > 0 ? Number(data.expires_in) : 7 * 24 * 60 * 60
  const createdAt =
    Number(data.created_at) > 0
      ? Number(data.created_at)
      : Math.floor(Date.now() / 1000)
  const now = new Date().toISOString()
  return {
    access_token: String(data.access_token),
    refresh_token: String(data.refresh_token),
    token_type: data.token_type || 'bearer',
    scope: data.scope,
    expires_at: (createdAt + expiresIn) * 1000,
    obtained_at: now,
    updated_at: now,
  }
}

async function refreshTraktOAuth({
  clientId,
  clientSecret,
  redirectUri,
  refreshToken,
}) {
  if (!clientId) throw new Error('TRAKT_CLIENT_ID is required to refresh the Trakt token.')
  if (!redirectUri) {
    throw new Error(
      'TRAKT_REDIRECT_URI is required to refresh the Trakt token. Copy it from https://app.trakt.tv/settings/apps into .env.',
    )
  }

  const body = {
    client_id: clientId,
    redirect_uri: redirectUri,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  }
  if (clientSecret) body.client_secret = clientSecret

  const res = await fetch(TRAKT_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': TRAKT_USER_AGENT,
    },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let data = null
  try {
    data = JSON.parse(text)
  } catch {
    // handled below
  }

  if (!res.ok || !data?.access_token || !data?.refresh_token) {
    const message =
      data?.error_description || data?.error || text.slice(0, 300) || `HTTP ${res.status}`
    const error = new Error(`Trakt token refresh failed (${res.status}): ${message}`)
    error.status = res.status
    error.oauthError = data?.error
    throw error
  }

  return normalizeTokenResponse(data)
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function resolveAccessToken(config, { forceRefresh = false } = {}) {
  const state = await readTraktTokenState(config)
  if (!state) {
    throw new Error(
      'No Trakt OAuth token found in Cloudflare KV. Run `npm run trakt:login` once (requires TRAKT_CLIENT_ID and TRAKT_REDIRECT_URI in .env) to authorize Trakt.',
    )
  }

  if (
    !forceRefresh &&
    state.access_token &&
    state.expires_at - Date.now() > TOKEN_REFRESH_MARGIN_MS
  ) {
    return state
  }

  if (!state.refresh_token) {
    throw new Error(
      'Trakt token in Cloudflare KV has no refresh_token. Run `npm run trakt:login` to authorize Trakt again.',
    )
  }

  try {
    const refreshed = await refreshTraktOAuth({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri: config.redirectUri,
      refreshToken: state.refresh_token,
    })
    await writeTraktTokenState(config, refreshed)
    return refreshed
  } catch (error) {
    if (error.oauthError === 'invalid_grant' || error.status === 400) {
      // Refresh tokens are single-use. If another build refreshed first, the
      // fresh pair may already be in KV (possibly after a short propagation
      // delay), so re-read before giving up.
      for (const delayMs of [0, 2000, 5000]) {
        if (delayMs) await sleep(delayMs)
        const latest = await readTraktTokenState(config)
        if (
          latest &&
          latest.access_token !== state.access_token &&
          latest.expires_at - Date.now() > TOKEN_REFRESH_MARGIN_MS
        ) {
          return latest
        }
      }
      throw new Error(
        `Trakt rejected the refresh token (${error.message}). It may have been rotated by another build or revoked. Run \`npm run trakt:login\` to re-authorize.`,
      )
    }
    throw error
  }
}

/**
 * Returns a valid Trakt user access token, refreshing and persisting the
 * rotating token pair in Cloudflare KV when it is close to expiry.
 */
export async function getTraktAccessToken(config, options = {}) {
  const forceRefresh = Boolean(options.forceRefresh)
  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.expires_at - Date.now() > TOKEN_REFRESH_MARGIN_MS
  ) {
    return cachedToken.access_token
  }

  if (!tokenInFlight) {
    tokenInFlight = resolveAccessToken(config, { forceRefresh })
      .then((state) => {
        cachedToken = state
        return state
      })
      .finally(() => {
        tokenInFlight = null
      })
  }

  const state = await tokenInFlight
  return state.access_token
}

export function resetTraktTokenCache() {
  cachedToken = null
  tokenInFlight = null
}
