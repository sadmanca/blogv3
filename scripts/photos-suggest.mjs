#!/usr/bin/env node
/**
 * Suggest /photos/ entries from images embedded in blog posts.
 *
 * Usage: bun run photos:suggest [--json]
 *
 * Scans src/content/blog/&#42;&#42;/index.mdx for imported local images + nearby alt/caption
 * text and prints ready-to-edit PhotoDefinition suggestions. This is a curation
 * helper — screenshots and diagrams are listed too, so copy only the real photos
 * you want into public/photos/ (or reuse existing public/ paths) and add them to
 * src/data/photos.ts.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BLOG_ROOT = path.join(ROOT, 'src', 'content', 'blog')
const PHOTOS_DATA = path.join(ROOT, 'src', 'data', 'photos.ts')

function walk(dir) {
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (entry.name === 'index.mdx' || entry.name === 'index.md') out.push(full)
  }
  return out
}

function slugFromFile(file) {
  const text = fs.readFileSync(file, 'utf8')
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  const slug = frontmatter?.[1]?.match(/^slug:\s*(.+?)\s*$/m)?.[1]?.replace(/^['"]|['"]$/g, '')
  return slug || path.basename(path.dirname(file)).replace(/^\d{4}-\d{2}-\d{2}-/, '')
}

function readDimensions(file) {
  try {
    const buf = fs.readFileSync(file)
    if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const fourcc = buf.toString('ascii', 12, 16)
      if (fourcc === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) }
      if (fourcc === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff }
      if (fourcc === 'VP8L') {
        const bits = buf.readUInt32LE(21)
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
      }
    }
    if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
    }
    if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2
      while (i < buf.length) {
        if (buf[i] !== 0xff) {
          i += 1
          continue
        }
        const marker = buf[i + 1]
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) }
        }
        i += 2 + buf.readUInt16BE(i + 2)
      }
    }
  } catch {
    // ignore unreadable images
  }
  return { width: 1200, height: 800 }
}

const existing = fs.existsSync(PHOTOS_DATA) ? fs.readFileSync(PHOTOS_DATA, 'utf8') : ''
const suggestions = []
const seen = new Set()

for (const file of walk(BLOG_ROOT).sort()) {
  const dir = path.dirname(file)
  const text = fs.readFileSync(file, 'utf8')
  const imports = new Map()
  for (const match of text.matchAll(/import\s+(\w+)\s+from\s+['"]\.\/([^'"]+\.(?:jpe?g|png|webp|avif))['"]/gi)) {
    imports.set(match[1], match[2])
  }
  for (const match of text.matchAll(/<Image\s+[\s\S]*?\bsrc=\{(\w+)\}[\s\S]*?\/?>/g)) {
    const rel = imports.get(match[1])
    if (!rel) continue
    const abs = path.join(dir, rel)
    const publicPath = `/blog/${path.basename(dir)}/${rel.replace(/^images\//, 'images/')}`
    if (seen.has(publicPath)) continue
    seen.add(publicPath)
    const tag = match[0]
    const alt = tag.match(/\balt="([^"]+)"/)?.[1] ?? ''
    const after = text.slice(match.index + tag.length, match.index + tag.length + 500)
    const figcaption = after.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1]?.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
    const dims = readDimensions(abs)
    const base = path.basename(abs, path.extname(abs)).replace(/^\d+[-_]/, '')
    const id = `${slugFromFile(file)}-${base}`.replace(/[^a-z0-9]+/gi, '-').toLowerCase()
    suggestions.push({
      id,
      src: publicPath,
      candidateFile: path.relative(ROOT, abs).replaceAll('\\', '/'),
      width: dims.width,
      height: dims.height,
      alt: alt || figcaption || base,
      caption: (figcaption || alt || base).replace(/\s+/g, ' ').trim().slice(0, 140),
      href: `/blog/${slugFromFile(file)}/`,
      alreadyListed: existing.includes(publicPath) || existing.includes(`/${base}.`),
    })
  }
}

const jsonMode = process.argv.includes('--json')
if (jsonMode) {
  console.log(JSON.stringify(suggestions, null, 2))
} else {
  const fresh = suggestions.filter((item) => !item.alreadyListed)
  console.log(`Found ${suggestions.length} embedded images (${fresh.length} not yet in src/data/photos.ts):\n`)
  for (const item of suggestions) {
    if (item.alreadyListed) continue
    console.log(`- ${item.id} (${item.width}×${item.height}) ${item.candidateFile}`)
    console.log(`  caption: ${item.caption}`)
    console.log(`  href:    ${item.href}`)
  }
  console.log('\nCopy selected files under public/photos/ and append entries to src/data/photos.ts.')
}
