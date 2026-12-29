import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { parse as parseYaml } from 'yaml'
import { parseMarkdown } from '@zbsearch/docs-index/node'
import { loadDotEnv, readKvJson, writeKvJson } from './lib/trakt-auth.mjs'

const CONTENT_DIR = path.resolve('src/content/blog')
const OUTPUT_PATH = path.resolve('src/generated/related-posts.json')

const MODEL = '@cf/google/embeddinggemma-2'
const DIMENSIONS = 768
const TASK_PREFIX = 'task: sentence similarity | query: '
const MAX_INPUT_CHARS = 24000
const TOP_MATCHES_TO_STORE = 5
const CACHE_KEY = 'related-post-embeddings-v1'
const CACHE_VERSION = 1
const BATCH_SIZE = 5
// Small explicit-tag boost breaks near-ties in favor of posts sharing topics.
const TAG_BOOST = 0.06

const STOP_WORDS = new Set(
  'a an and are as at be been but by can could did do does for from had has have how i if in into is it its just like made make many may me more most much must my need no not of on one only or other our out over own same see should so some such take than that the their them then there these they thing things this those through to too two under up use used using very want was way ways we well were what when where which while who will with would you your'.split(
    ' ',
  ),
)

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function parseFrontmatter(source) {
  const normalized = source.replace(/^\uFEFF/, '').trimStart()
  const match = normalized.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/)
  if (!match) return {}
  try {
    return parseYaml(match[1]) ?? {}
  } catch {
    return {}
  }
}

function findPostFiles(dir = CONTENT_DIR, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      findPostFiles(fullPath, results)
    } else if (entry.isFile() && /^index\.mdx?$/.test(entry.name)) {
      results.push(fullPath)
    }
  }
  return results
}

function postIdFor(filePath, data) {
  if (typeof data.slug === 'string' && data.slug.trim()) return data.slug.trim()
  const rel = path.relative(CONTENT_DIR, filePath).replace(/\\/g, '/')
  return rel.replace(/\/index\.mdx?$/, '').replace(/\.mdx?$/, '')
}

function buildPostRecord(filePath, source, data) {
  const id = postIdFor(filePath, data)
  const parsed = parseMarkdown(source, { dialect: 'mdx' })
  const sections = (parsed.sections ?? []).filter((section) => section.content.trim())
  const title =
    typeof data.title === 'string' && data.title.trim()
      ? data.title.trim()
      : parsed.title ?? id
  const description =
    typeof data.description === 'string' ? data.description.trim() : ''
  const tags = Array.isArray(data.tags)
    ? data.tags.filter((tag) => typeof tag === 'string' && tag.trim()).map((tag) => tag.trim())
    : []
  const headings = [
    ...new Set(
      sections
        .map((section) => section.heading?.trim())
        .filter((heading) => Boolean(heading)),
    ),
  ]
  const fullBody = sections
    .map((section) => `${section.heading ? `## ${section.heading}\n` : ''}${section.content.trim()}`)
    .join('\n\n')

  const introLines = [`Title: ${title}`]
  if (description) introLines.push(`Description: ${description}`)
  if (tags.length > 0) introLines.push(`Tags: ${tags.join(', ')}`)
  if (headings.length > 0) introLines.push(`Headings: ${headings.join(' | ')}`)
  const intro = introLines.join('\n')
  const bodyBudget = Math.max(0, MAX_INPUT_CHARS - intro.length - 2)
  const document = `${intro}\n\n${fullBody.slice(0, bodyBudget)}`.trim()

  const hash = crypto
    .createHash('sha256')
    .update(`${MODEL}\n${DIMENSIONS}\n${TASK_PREFIX}\n${document}`)
    .digest('hex')

  return {
    id,
    title,
    description,
    tags,
    headings,
    document,
    bodyExcerpt: fullBody.slice(0, 6000),
    hash,
  }
}

function normalizeVector(vector) {
  const out = new Float32Array(DIMENSIONS)
  let sumSquares = 0
  for (let i = 0; i < DIMENSIONS; i += 1) {
    const value = Number(vector[i])
    const safe = Number.isFinite(value) ? value : 0
    out[i] = safe
    sumSquares += safe * safe
  }
  const norm = Math.sqrt(sumSquares)
  if (norm > 0) {
    for (let i = 0; i < DIMENSIONS; i += 1) out[i] /= norm
  }
  return out
}

function encodeVector(vector) {
  const normalized = normalizeVector(vector)
  return Buffer.from(normalized.buffer).toString('base64')
}

function decodeVector(encoded) {
  if (typeof encoded !== 'string') return null
  const buffer = Buffer.from(encoded, 'base64')
  if (buffer.byteLength !== DIMENSIONS * 4) return null
  const bytes = new Uint8Array(buffer.byteLength)
  bytes.set(buffer)
  return new Float32Array(bytes.buffer)
}

function dotProduct(a, b) {
  let sum = 0
  for (let i = 0; i < DIMENSIONS; i += 1) sum += a[i] * b[i]
  return sum
}

function getAiConfig() {
  const token = process.env.WORKERS_AI_API_TOKEN
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID
  if (!token || !accountId) return null
  return { token, accountId }
}

function getKvConfig() {
  return {
    namespaceId: process.env.TRAKT_KV_NAMESPACE_ID || undefined,
  }
}

function isEmbeddingCache(value) {
  return (
    value &&
    typeof value === 'object' &&
    value.version === CACHE_VERSION &&
    value.model === MODEL &&
    value.dimensions === DIMENSIONS &&
    value.entries &&
    typeof value.entries === 'object'
  )
}

async function loadEmbeddingCache(warnings) {
  try {
    const cached = await readKvJson(CACHE_KEY, getKvConfig())
    if (!isEmbeddingCache(cached)) return {}
    return cached.entries
  } catch (error) {
    warnings.push(`Could not read embedding cache (${error.message}); continuing without cached vectors.`)
    return {}
  }
}

async function requestEmbeddings(texts, aiConfig) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${aiConfig.accountId}/ai/run/${MODEL}`
  let lastError = null

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    let response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${aiConfig.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ input: texts }),
        signal: AbortSignal.timeout(60_000),
      })
    } catch (error) {
      lastError = new Error(`Workers AI request failed: ${error.message}`)
      if (attempt < 4) await sleep(500 * 2 ** (attempt - 1))
      continue
    }

    const raw = await response.text()
    let payload = null
    try {
      payload = JSON.parse(raw)
    } catch {}

    if (response.ok && payload?.success && Array.isArray(payload.result?.data)) {
      const items = payload.result.data
      if (items.length !== texts.length) {
        throw new Error(
          `Workers AI returned ${items.length} embeddings for ${texts.length} inputs.`,
        )
      }
      const ordered = items
        .map((item, index) => ({
          index: Number.isInteger(item?.index) ? item.index : index,
          vector: Array.isArray(item?.embedding) ? item.embedding : item,
        }))
        .sort((a, b) => a.index - b.index)
      const vectors = ordered.map(({ vector }) => {
        if (!Array.isArray(vector) || vector.length !== DIMENSIONS) {
          throw new Error(
            `Workers AI returned an unexpected embedding size (${Array.isArray(vector) ? vector.length : typeof vector}); expected ${DIMENSIONS}.`,
          )
        }
        return normalizeVector(vector)
      })
      return {
        vectors,
        neurons: Number(payload.result.usage?.neurons) || 0,
        tokens: Number(payload.result.usage?.total_tokens) || 0,
      }
    }

    lastError = new Error(
      `Workers AI returned HTTP ${response.status}: ${JSON.stringify(payload?.errors ?? raw.slice(0, 200))}`,
    )
    const retryable = response.status === 408 || response.status === 429 || response.status >= 500
    if (!retryable || attempt === 4) break
    await sleep(500 * 2 ** (attempt - 1))
  }

  throw lastError ?? new Error('Workers AI request failed.')
}

async function embedMissingPosts(missingPosts, aiConfig, warnings) {
  const results = new Array(missingPosts.length).fill(null)
  let neurons = 0
  let tokens = 0

  for (let start = 0; start < missingPosts.length; start += BATCH_SIZE) {
    const batch = missingPosts.slice(start, start + BATCH_SIZE)
    try {
      const response = await requestEmbeddings(
        batch.map((post) => `${TASK_PREFIX}${post.document}`),
        aiConfig,
      )
      response.vectors.forEach((vector, index) => {
        results[start + index] = vector
      })
      neurons += response.neurons
      tokens += response.tokens
    } catch (error) {
      warnings.push(
        `Could not embed ${batch.length} post(s) (${batch.map((post) => post.id).join(', ')}): ${error.message}`,
      )
    }
  }

  return { results, neurons, tokens }
}

function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9+#'-]*/g) ?? []).filter(
    (token) => token.length >= 3 && !STOP_WORDS.has(token),
  )
}

function addWeightedTerms(map, text, weight) {
  for (const token of tokenize(text)) {
    map.set(token, (map.get(token) ?? 0) + weight)
  }
}

function fallbackTermsForPost(post) {
  const terms = new Map()
  addWeightedTerms(terms, post.title, 4)
  for (const tag of post.tags) addWeightedTerms(terms, tag, 5)
  addWeightedTerms(terms, post.description, 2)
  for (const heading of post.headings) addWeightedTerms(terms, heading, 1.5)
  addWeightedTerms(terms, post.bodyExcerpt, 1)
  return terms
}

function tagSimilarity(a, b) {
  if (a.tags.length === 0 || b.tags.length === 0) return 0
  const setA = new Set(a.tags.map((tag) => tag.toLowerCase()))
  const setB = new Set(b.tags.map((tag) => tag.toLowerCase()))
  let shared = 0
  for (const tag of setA) if (setB.has(tag)) shared += 1
  const union = new Set([...setA, ...setB]).size
  return union > 0 ? shared / union : 0
}

function buildFallbackRelatedMap(posts) {
  const rawTerms = posts.map(fallbackTermsForPost)
  const documentFrequency = new Map()
  for (const terms of rawTerms) {
    for (const term of terms.keys()) {
      documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1)
    }
  }
  const totalPosts = posts.length
  const weighted = rawTerms.map((terms) => {
    const vector = new Map()
    let normSquared = 0
    for (const [term, weight] of terms) {
      const idf = Math.log((totalPosts + 1) / ((documentFrequency.get(term) ?? 0) + 1)) + 1
      const value = weight * idf
      vector.set(term, value)
      normSquared += value * value
    }
    return { vector, norm: Math.sqrt(normSquared) }
  })

  const related = {}
  for (let i = 0; i < posts.length; i += 1) {
    const current = weighted[i]
    const scores = []
    for (let j = 0; j < posts.length; j += 1) {
      if (i === j) continue
      const other = weighted[j]
      let dot = 0
      const [smaller, larger] =
        current.vector.size <= other.vector.size
          ? [current.vector, other.vector]
          : [other.vector, current.vector]
      for (const [term, value] of smaller) {
        const otherValue = larger.get(term)
        if (otherValue !== undefined) dot += value * otherValue
      }
      const denominator = current.norm * other.norm
      const termScore = denominator > 0 ? dot / denominator : 0
      const score = termScore + tagSimilarity(posts[i], posts[j]) * 0.08
      scores.push({ id: posts[j].id, score })
    }
    scores.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    related[posts[i].id] = scores.slice(0, TOP_MATCHES_TO_STORE).map(({ id, score }) => ({
      id,
      score: Number(score.toFixed(4)),
    }))
  }
  return related
}

function buildSemanticRelatedMap(posts, vectors) {
  const related = {}
  for (const post of posts) {
    const currentVector = vectors.get(post.id)
    const scores = posts
      .filter((other) => other.id !== post.id)
      .map((other) => ({
        id: other.id,
        score:
          dotProduct(currentVector, vectors.get(other.id)) +
          TAG_BOOST * tagSimilarity(post, other),
      }))
    scores.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    related[post.id] = scores.slice(0, TOP_MATCHES_TO_STORE).map(({ id, score }) => ({
      id,
      score: Number(score.toFixed(4)),
    }))
  }
  return related
}

export async function generateRelatedPosts() {
  loadDotEnv()
  const warnings = []

  const posts = []
  for (const filePath of findPostFiles().sort()) {
    const source = fs.readFileSync(filePath, 'utf8')
    const data = parseFrontmatter(source)
    if (data.draft === true) continue
    posts.push(buildPostRecord(filePath, source, data))
  }

  const cachedEntries = await loadEmbeddingCache(warnings)
  const vectors = new Map()
  const reusedCacheIds = new Set()
  const missingPosts = []

  for (const post of posts) {
    const cachedEntry = cachedEntries[post.id]
    if (cachedEntry && cachedEntry.hash === post.hash) {
      const vector = decodeVector(cachedEntry.vector)
      if (vector) {
        vectors.set(post.id, vector)
        reusedCacheIds.add(post.id)
        continue
      }
    }
    missingPosts.push(post)
  }

  let embeddedCount = 0
  let neurons = 0
  let inputTokens = 0
  let cacheDirty = false

  if (missingPosts.length > 0) {
    const aiConfig = getAiConfig()
    if (!aiConfig) {
      warnings.push(
        'Workers AI credentials are not configured (WORKERS_AI_API_TOKEN / CLOUDFLARE_ACCOUNT_ID); using fallback related posts.',
      )
    } else {
      const embedded = await embedMissingPosts(missingPosts, aiConfig, warnings)
      neurons += embedded.neurons
      inputTokens += embedded.tokens
      missingPosts.forEach((post, index) => {
        const vector = embedded.results[index]
        if (vector) {
          vectors.set(post.id, vector)
          embeddedCount += 1
          cacheDirty = true
        }
      })
    }
  }

  const nextEntries = {}
  for (const post of posts) {
    if (reusedCacheIds.has(post.id)) {
      nextEntries[post.id] = cachedEntries[post.id]
    } else if (vectors.has(post.id)) {
      nextEntries[post.id] = {
        hash: post.hash,
        vector: encodeVector(vectors.get(post.id)),
      }
    }
  }
  if (Object.keys(cachedEntries).some((id) => !nextEntries[id])) cacheDirty = true

  if (cacheDirty) {
    try {
      await writeKvJson(
        CACHE_KEY,
        {
          version: CACHE_VERSION,
          model: MODEL,
          dimensions: DIMENSIONS,
          updatedAt: new Date().toISOString(),
          entries: nextEntries,
        },
        getKvConfig(),
      )
    } catch (error) {
      warnings.push(`Could not write embedding cache (${error.message}).`)
    }
  }

  const allEmbedded = posts.length > 0 && posts.every((post) => vectors.has(post.id))
  const fallback = posts.length > 1 && !allEmbedded
  if (fallback) {
    warnings.push('Using deterministic tag/title fallback for related posts.')
  }

  const relatedMap = fallback
    ? buildFallbackRelatedMap(posts)
    : allEmbedded
      ? buildSemanticRelatedMap(posts, vectors)
      : {}

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true })
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(relatedMap, null, 2)}\n`, 'utf8')

  for (const warning of warnings) {
    console.warn(`[related-posts] ${warning}`)
  }

  return {
    posts: posts.length,
    embedded: embeddedCount,
    cached: reusedCacheIds.size,
    fallback,
    neurons,
    inputTokens,
    path: OUTPUT_PATH,
    warnings,
  }
}
