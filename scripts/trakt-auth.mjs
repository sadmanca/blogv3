#!/usr/bin/env node
import {
  DEFAULT_KV_NAMESPACE_TITLE,
  loadDotEnv,
  normalizeTokenResponse,
  resolveKvNamespaceId,
  writeTraktTokenState,
} from './lib/trakt-auth.mjs'

const TRAKT_USER_AGENT = 'blogv3/1.0.0'
const DEVICE_CODE_URL = 'https://auth.trakt.tv/oauth/device/code'
const DEVICE_TOKEN_URL = 'https://auth.trakt.tv/oauth/device/token'

function fail(message) {
  console.error(`\n❌ ${message}`)
  process.exit(1)
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function postJson(url, body) {
  const res = await fetch(url, {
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
    // leave data null
  }
  return { res, data, text }
}

async function main() {
  loadDotEnv()

  const clientId = process.env.TRAKT_CLIENT_ID
  const redirectUri = process.env.TRAKT_REDIRECT_URI
  const clientSecret = process.env.TRAKT_CLIENT_SECRET || undefined
  const namespaceId = process.env.TRAKT_KV_NAMESPACE_ID || undefined
  const namespaceTitle =
    process.env.TRAKT_KV_NAMESPACE_TITLE || DEFAULT_KV_NAMESPACE_TITLE

  if (!clientId) {
    fail('TRAKT_CLIENT_ID is missing. Add it to .env (or the environment).')
  }
  if (!redirectUri) {
    fail(
      'TRAKT_REDIRECT_URI is missing. Copy the Redirect URI from https://app.trakt.tv/settings/apps into .env — it is required for token refreshes.',
    )
  }

  let kvId
  try {
    kvId = await resolveKvNamespaceId({
      namespaceId,
      namespaceTitle,
    })
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error))
  }
  console.log(`Cloudflare KV namespace: ${namespaceTitle} (${kvId})`)

  const { res: codeRes, data: codeData, text: codeText } = await postJson(
    DEVICE_CODE_URL,
    { client_id: clientId },
  )
  if (!codeRes.ok || !codeData?.device_code || !codeData?.user_code) {
    fail(
      `Could not start Trakt device login (${codeRes.status}): ${codeData?.error_description || codeData?.error || codeText.slice(0, 300)}`,
    )
  }

  const verificationUrl = codeData.verification_url || 'https://auth.trakt.tv/activate'
  console.log('\nAuthorize this app on Trakt:')
  console.log(`  1. Open: ${verificationUrl}`)
  console.log(`  2. Enter code: ${codeData.user_code}`)
  console.log('\nWaiting for approval...')

  const intervalMs = Math.max(1, Number(codeData.interval) || 5) * 1000
  const deadline = Date.now() + (Number(codeData.expires_in) || 600) * 1000
  let tokenData = null

  while (Date.now() < deadline) {
    await sleep(intervalMs)
    const { res, data, text } = await postJson(DEVICE_TOKEN_URL, {
      code: codeData.device_code,
      client_id: clientId,
    })

    if (res.status === 200 && data?.access_token) {
      tokenData = data
      break
    }
    if (res.status === 400) continue // pending approval
    if (res.status === 429) {
      // polling too fast — wait an extra interval
      await sleep(intervalMs)
      continue
    }
    if (res.status === 404) fail('Trakt device code is invalid. Run `npm run trakt:login` again.')
    if (res.status === 409) fail('This Trakt device code was already used. Run `npm run trakt:login` again.')
    if (res.status === 410) fail('The Trakt device code expired. Run `npm run trakt:login` again.')
    if (res.status === 418) fail('Trakt authorization was denied.')
    fail(
      `Unexpected Trakt device-token response (${res.status}): ${data?.error_description || data?.error || text.slice(0, 300)}`,
    )
  }

  if (!tokenData) {
    fail('Timed out waiting for Trakt approval. Run `npm run trakt:login` again.')
  }

  let state
  try {
    state = normalizeTokenResponse(tokenData)
    // redirectUri/clientSecret aren't needed to write, but validate we have
    // what future refreshes will need.
    if (!redirectUri) throw new Error('Missing TRAKT_REDIRECT_URI')
    await writeTraktTokenState({ namespaceId: kvId, namespaceTitle }, state)
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error))
  }

  console.log('\n✅ Trakt authorized and tokens stored in Cloudflare KV.')
  console.log(`   Access token expires: ${new Date(state.expires_at).toISOString()}`)
  console.log(
    `   Future builds will refresh automatically${clientSecret ? '' : ' (TRAKT_CLIENT_SECRET not set; optional)'}.`,
  )
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)))
