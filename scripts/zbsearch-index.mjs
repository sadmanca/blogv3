import fs from 'node:fs'
import path from 'node:path'
import { parse as parseYaml } from 'yaml'
import { HIERARCHY_SEPARATOR } from '@zbsearch/docs-index'
import {
  buildIndexAuto,
  parseMarkdown,
} from '@zbsearch/docs-index/node'

const CONTENT_DIR = path.resolve('src/content/blog')
const PUBLIC_DIR = path.resolve('public')
const STATIC_DIR = path.join(PUBLIC_DIR, 'zbsearch-static')
const PAYLOAD_PATH = path.join(PUBLIC_DIR, 'zbsearch-index.json')
const BASE_URL = '/zbsearch-static/'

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

async function buildRecords() {
  const files = findPostFiles().sort()
  const records = []

  for (const filePath of files) {
    const source = fs.readFileSync(filePath, 'utf8')
    const data = parseFrontmatter(source)
    if (data.draft === true) continue

    const parsed = parseMarkdown(source, { dialect: 'mdx' })
    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : parsed.title ?? postIdFor(filePath, data)
    const id = postIdFor(filePath, data)
    const postUrl = `/blog/${id}/`
    const sections = parsed.sections.filter((section) => section.content.trim())

    for (const section of sections) {
      records.push({
        title,
        section: section.heading || title,
        hierarchy: [title, ...section.ancestors].join(HIERARCHY_SEPARATOR),
        content: section.content,
        url: `${postUrl}${section.anchor ? `#${section.anchor}` : ''}`,
        category: 'Blog',
        path: section.ancestors.join(HIERARCHY_SEPARATOR),
      })
    }

    if (sections.length === 0 && typeof data.description === 'string' && data.description.trim()) {
      records.push({
        title,
        section: title,
        hierarchy: title,
        content: data.description.trim(),
        url: postUrl,
        category: 'Blog',
        path: '',
      })
    }
  }

  return records
}

export async function generateZbsearchIndex() {
  const records = await buildRecords()
  const result = await buildIndexAuto(records, 'english', {
    baseUrl: BASE_URL,
    inlineLimitBytes: 128 * 1024,
  })

  fs.mkdirSync(PUBLIC_DIR, { recursive: true })
  fs.writeFileSync(PAYLOAD_PATH, result.payloadJson, 'utf8')

  fs.rmSync(STATIC_DIR, { recursive: true, force: true })
  if (result.staticFiles) {
    for (const [relativePath, bytes] of result.staticFiles) {
      const target = path.join(STATIC_DIR, relativePath)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, bytes)
    }
  }

  return {
    records: records.length,
    payloadPath: PAYLOAD_PATH,
    staticFiles: result.staticFiles?.size ?? 0,
  }
}

