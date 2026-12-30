import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { parse as parseYaml } from 'yaml'
import { parseMarkdown } from '@zbsearch/docs-index/node'
import { loadDotEnv, readKvJson, writeKvJson } from './lib/trakt-auth.mjs'

const CONTENT_DIR = path.resolve('src/content/blog')
const ABOUT_PATH = path.resolve('src/content/about/about.mdx')
const OUTPUT_PATH = path.resolve('public/sadman-gpt-index.json')

const MODEL = '@cf/google/embeddinggemma-2'
const DIMENSIONS = 768
const QUERY_PREFIX = 'task: search result | query: '
const DOC_TEMPLATE = (title, section, text) =>
  `title: ${title}${section ? ` — ${section}` : ''} | text: ${text}`
const CACHE_KEY = 'sadman-gpt-index-v1'
const CACHE_VERSION = 1
const BATCH_SIZE = 8
const CHUNK_TARGET_CHARS = 1400
const CHUNK_MAX_CHARS = 1900
const MAX_CHUNKS_PER_POST = 80

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function parseFrontmatter(source) {
  const normalized = source.replace(/^\uFEFF/, '').trimStart()
  const match = normalized.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/)
  if (!match) return { data: {}, body: normalized }
  let data = {}
  try {
    data = parseYaml(match[1]) ?? {}
  } catch {
    data = {}
  }
  return { data, body: normalized.slice(match[0].length) }
}

function findPostFiles(dir = CONTENT_DIR, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) findPostFiles(fullPath, results)
    else if (entry.isFile() && /^index\.mdx?$/.test(entry.name)) results.push(fullPath)
  }
  return results
}

function postIdFor(filePath, data) {
  if (typeof data.slug === 'string' && data.slug.trim()) return data.slug.trim()
  const rel = path.relative(CONTENT_DIR, filePath).replace(/\\/g, '/')
  return rel.replace(/\/index\.mdx?$/, '').replace(/\.mdx?$/, '')
}

function cleanMarkdownSegment(raw) {
  let text = String(raw ?? '')
  // Strip MDX import/export statements and comments.
  text = text.replace(/^\s*(import|export)\s+.*$/gm, '')
  text = text.replace(/<!--[\s\S]*?-->/g, '')
  // Keep fenced code blocks and inline code intact while stripping tags elsewhere.
  const parts = text.split(/(```[\s\S]*?```|`[^`\n]*`)/g)
  const cleaned = parts
    .map((part, index) => {
      if (index % 2 === 1) {
        // Code span/block: trim very long blocks so chunks stay readable.
        if (part.startsWith('```')) {
          const inner = part.replace(/^```[^\n]*\n?/, '').replace(/```$/, '').trim()
          const clipped = inner.length > 480 ? `${inner.slice(0, 480)}…` : inner
          return clipped ? ` ${clipped} ` : ' '
        }
        return part.length > 160 ? part.slice(0, 160) : part
      }
      let segment = part
      // Drop JSX/HTML tags but keep text between paired component tags.
      segment = segment.replace(/<\/?[A-Za-z][^>]*>/g, ' ')
      // Markdown images -> drop; links -> keep label.
      segment = segment.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      segment = segment.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      segment = segment.replace(/^#{1,6}\s+/gm, '')
      segment = segment.replace(/\*\*([^*]+)\*\*/g, '$1')
      segment = segment.replace(/\*([^*\n]+)\*/g, '$1')
      segment = segment.replace(/__([^_]+)__/g, '$1')
      segment = segment.replace(/~~([^~]+)~~/g, '$1')
      segment = segment.replace(/^\s*>\s?/gm, '')
      segment = segment.replace(/^\s*[-*+]\s+/gm, '• ')
      return segment
    })
    .join('')
  return cleaned
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n{3,} ?/g, '\n\n')
    .replace(/\n{2,}/g, '\n\n')
    .trim()
}

function splitLongParagraph(paragraph, maxChars) {
  if (paragraph.length <= maxChars) return [paragraph]
  const pieces = []
  let remaining = paragraph
  while (remaining.length > maxChars) {
    let cut = remaining.lastIndexOf('. ', maxChars)
    if (cut < maxChars * 0.5) cut = remaining.lastIndexOf(' ', maxChars)
    if (cut < maxChars * 0.5) cut = maxChars
    pieces.push(remaining.slice(0, cut + 1).trim())
    remaining = remaining.slice(cut + 1).trim()
  }
  if (remaining) pieces.push(remaining)
  return pieces
}

function chunkText(text) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .flatMap((paragraph) => splitLongParagraph(paragraph, CHUNK_MAX_CHARS))

  const chunks = []
  let current = ''
  for (const paragraph of paragraphs) {
    const candidate = current ? `${current}\n\n${paragraph}` : paragraph
    if (candidate.length <= CHUNK_TARGET_CHARS || !current) {
      current = candidate
      continue
    }
    chunks.push(current.trim())
    const overlap =
      current.length > 300
        ? current.slice(current.length - Math.min(200, Math.floor(current.length * 0.2)))
        : ''
    const trimmedOverlap = overlap.slice(Math.max(0, overlap.indexOf(' ') + 1))
    current = `${trimmedOverlap ? `${trimmedOverlap}\n\n` : ''}${paragraph}`.trim()
  }
  if (current.trim()) chunks.push(current.trim())
  return chunks.filter((chunk) => chunk.length >= 60)
}

function buildChunksForPost({ postId, post, sections }) {
  const chunks = []
  for (const section of sections) {
    const heading = typeof section.heading === 'string' ? section.heading.trim() : ''
    const anchor = typeof section.anchor === 'string' ? section.anchor.trim() : ''
    const cleaned = cleanMarkdownSegment(section.content ?? '')
    if (!cleaned || cleaned.length < 40) continue
    for (const text of chunkText(cleaned)) {
      chunks.push({
        postId,
        section: heading || 'Overview',
        anchor,
        text,
      })
    }
  }
  return chunks.slice(0, MAX_CHUNKS_PER_POST)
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
  if (norm > 0) for (let i = 0; i < DIMENSIONS; i += 1) out[i] /= norm
  return out
}

function encodeFloatVector(vector) {
  return Buffer.from(normalizeVector(vector).buffer).toString('base64')
}

function decodeFloatVector(encoded) {
  if (typeof encoded !== 'string') return null
  const buffer = Buffer.from(encoded, 'base64')
  if (buffer.byteLength !== DIMENSIONS * 4) return null
  const bytes = new Uint8Array(buffer.byteLength)
  bytes.set(buffer)
  return new Float32Array(bytes.buffer)
}

function encodeInt8Vector(vector) {
  const normalized = normalizeVector(vector)
  const bytes = new Int8Array(DIMENSIONS)
  for (let i = 0; i < DIMENSIONS; i += 1) {
    bytes[i] = Math.max(-127, Math.min(127, Math.round(normalized[i] * 127)))
  }
  return Buffer.from(bytes.buffer).toString('base64')
}

function getAiConfig() {
  const token = process.env.WORKERS_AI_API_TOKEN
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID
  if (!token || !accountId) return null
  return { token, accountId }
}

function getKvConfig() {
  return { namespaceId: process.env.TRAKT_KV_NAMESPACE_ID || undefined }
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
    warnings.push(`Could not read SadmanGPT embedding cache (${error.message}).`)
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
        throw new Error(`Workers AI returned ${items.length} embeddings for ${texts.length} inputs.`)
      }
      const vectors = items
        .map((item, index) => ({
          index: Number.isInteger(item?.index) ? item.index : index,
          vector: Array.isArray(item?.embedding) ? item.embedding : item,
        }))
        .sort((a, b) => a.index - b.index)
        .map(({ vector }) => {
          if (!Array.isArray(vector) || vector.length !== DIMENSIONS) {
            throw new Error(
              `Unexpected embedding size ${Array.isArray(vector) ? vector.length : typeof vector}; expected ${DIMENSIONS}.`,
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

function countWords(text) {
  return text.split(/\s+/).filter(Boolean).length
}

export async function generateSadmanGptIndex() {
  loadDotEnv()
  const warnings = []

  const posts = {}
  const rawChunks = []

  for (const filePath of findPostFiles().sort()) {
    const source = fs.readFileSync(filePath, 'utf8')
    const { data, body } = parseFrontmatter(source)
    if (data.draft === true) continue
    const postId = postIdFor(filePath, data)
    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : postId
    const url = `/blog/${postId}/`
    posts[postId] = { title, url }
    const parsed = parseMarkdown(body, { dialect: 'mdx' })
    const sections = (parsed.sections ?? []).map((section) => ({
      heading: section.heading ?? '',
      anchor: section.anchor ?? '',
      content: section.content ?? '',
    }))
    for (const chunk of buildChunksForPost({ postId, post: posts[postId], sections })) {
      rawChunks.push(chunk)
    }
  }

  // Include the About page as a first-class source so "who is Sadman" works.
  if (fs.existsSync(ABOUT_PATH)) {
    const source = fs.readFileSync(ABOUT_PATH, 'utf8')
    const { body } = parseFrontmatter(source)
    const parsed = parseMarkdown(body, { dialect: 'mdx' })
    const sections = (parsed.sections ?? []).map((section) => ({
      heading: section.heading ?? '',
      anchor: section.anchor ?? '',
      content: section.content ?? '',
    }))
    posts.about = { title: 'About Sadman Hossain', url: '/about/' }
    const aboutChunks = buildChunksForPost({ postId: 'about', post: posts.about, sections })
    if (aboutChunks.length === 0) {
      const cleaned = cleanMarkdownSegment(body)
      for (const text of chunkText(cleaned)) {
        aboutChunks.push({ postId: 'about', section: 'About', anchor: '', text })
      }
    }
    rawChunks.push(...aboutChunks)
  }

  const chunks = rawChunks.map((chunk, index) => {
    const post = posts[chunk.postId]
    const document = DOC_TEMPLATE(post.title, chunk.section, chunk.text)
    const hash = crypto
      .createHash('sha256')
      .update(`${MODEL}\n${DIMENSIONS}\n${document}`)
      .digest('hex')
    return {
      ...chunk,
      index,
      document,
      hash,
    }
  })

  const cachedEntries = await loadEmbeddingCache(warnings)
  const vectors = new Map()
  const reused = new Set()
  const missing = []

  for (const chunk of chunks) {
    const entry = cachedEntries[chunk.hash]
    if (entry?.vector) {
      const vector = decodeFloatVector(entry.vector)
      if (vector) {
        vectors.set(chunk.hash, vector)
        reused.add(chunk.hash)
        continue
      }
    }
    missing.push(chunk)
  }

  let embeddedCount = 0
  let neurons = 0
  let inputTokens = 0
  let cacheDirty = false
  let aiAvailable = true

  if (missing.length > 0) {
    const aiConfig = getAiConfig()
    if (!aiConfig) {
      aiAvailable = false
      warnings.push(
        'Workers AI credentials are not configured (WORKERS_AI_API_TOKEN / CLOUDFLARE_ACCOUNT_ID); SadmanGPT will use keyword retrieval.',
      )
    } else {
      // Deduplicate identical documents before calling Workers AI.
      const pending = []
      const seenHashes = new Set()
      for (const chunk of missing) {
        if (seenHashes.has(chunk.hash)) continue
        seenHashes.add(chunk.hash)
        pending.push(chunk)
      }
      for (let start = 0; start < pending.length; start += BATCH_SIZE) {
        const batch = pending.slice(start, start + BATCH_SIZE)
        try {
          const response = await requestEmbeddings(
            batch.map((chunk) => chunk.document),
            aiConfig,
          )
          response.vectors.forEach((vector, i) => {
            vectors.set(batch[i].hash, vector)
          })
          embeddedCount += response.vectors.length
          neurons += response.neurons
          inputTokens += response.tokens
          cacheDirty = true
        } catch (error) {
          warnings.push(
            `Could not embed ${batch.length} chunk(s) from ${batch[0]?.postId ?? 'unknown'}: ${error.message}`,
          )
          aiAvailable = false
          break
        }
      }
    }
  }

  const nextEntries = {}
  for (const chunk of chunks) {
    if (reused.has(chunk.hash) && cachedEntries[chunk.hash]) {
      nextEntries[chunk.hash] = cachedEntries[chunk.hash]
    } else if (vectors.has(chunk.hash)) {
      nextEntries[chunk.hash] = { vector: encodeFloatVector(vectors.get(chunk.hash)) }
    }
  }
  const currentHashes = new Set(chunks.map((chunk) => chunk.hash))
  if (Object.keys(cachedEntries).some((hash) => !currentHashes.has(hash))) {
    cacheDirty = true
  }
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
      warnings.push(`Could not write SadmanGPT embedding cache (${error.message}).`)
    }
  }

  const embeddedChunks = chunks.filter((chunk) => vectors.has(chunk.hash))
  const fallback = embeddedChunks.length === 0 && chunks.length > 0

  const output = {
    version: 1,
    generatedAt: new Date().toISOString(),
    model: MODEL,
    dimensions: DIMENSIONS,
    queryPrefix: QUERY_PREFIX,
    embeddingMode: fallback ? 'keyword' : 'hybrid',
    posts,
    chunks: chunks.map((chunk) => ({
      id: `${chunk.postId}::${chunk.anchor || 'overview'}::${chunk.index}`,
      postId: chunk.postId,
      section: chunk.section,
      anchor: chunk.anchor,
      text: chunk.text,
      vector: vectors.has(chunk.hash) ? encodeInt8Vector(vectors.get(chunk.hash)) : '',
      words: countWords(chunk.text),
    })),
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true })
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output), 'utf8')

  for (const warning of warnings) {
    console.warn(`[sadman-gpt] ${warning}`)
  }

  return {
    posts: Object.keys(posts).length,
    chunks: chunks.length,
    embedded: embeddedCount,
    cached: reused.size,
    fallback,
    neurons,
    inputTokens,
    path: OUTPUT_PATH,
    warnings,
  }
}
