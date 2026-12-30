import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { parse as parseYaml } from 'yaml'
import { parseMarkdown } from '@zbsearch/docs-index/node'
import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'
import { renderIconSvg } from './lib/icons.mjs'

const require = createRequire(import.meta.url)

const CONTENT_DIR = path.resolve('src/content/blog')
const OUTPUT_DIR = path.resolve('public/og')
const CACHE_DIR = path.resolve('.cache')
const MANIFEST_PATH = path.join(CACHE_DIR, 'og-cards.json')
const FONT_DIR = path.resolve('scripts/og-fonts')
const TEMPLATE_VERSION = 3

const SITE_TITLE = 'Sadman Hossain'
const SITE_DESCRIPTION = 'Sometimes boring explorations into a world of software and beyond.'
const SITE_URL = 'sadman.ca'

const h = (type, props, ...children) => ({ type, props: { ...props, children } })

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

function formatDate(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.valueOf())) return ''
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function getReadingMinutes(body) {
  const parsed = parseMarkdown(body, { dialect: 'mdx' })
  const text = (parsed.sections ?? [])
    .map((section) => section.content ?? '')
    .join(' ')
    .replace(/<[^>]+>/g, ' ')
  const words = text.split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 200))
}

function getThumbnailColors(data) {
  const theme = data.thumbnailTheme === 'light-on-dark' ? 'light-on-dark' : 'dark-on-light'
  const defaults = {
    'dark-on-light': { icon: '#374151', bg: '#f3f4f6' },
    'light-on-dark': { icon: '#f9fafb', bg: '#374151' },
  }[theme]

  const iconLight = data.thumbnailIconColor ?? defaults.icon
  const bgLight = data.thumbnailBgColor ?? defaults.bg
  return { icon: cssColorToHex(iconLight), bg: cssColorToHex(bgLight) }
}

function cssColorToHex(value) {
  if (typeof value !== 'string') return '#374151'
  const input = value.trim()
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(input)) {
    if (input.length === 4) {
      return `#${input[1]}${input[1]}${input[2]}${input[2]}${input[3]}${input[3]}`
    }
    return input.slice(0, 7)
  }
  const oklch = input.match(/oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?(?:\s*\/\s*[\d.]+)?\s*\)/i)
  if (oklch) {
    const l = oklch[1].endsWith('%') ? parseFloat(oklch[1]) / 100 : parseFloat(oklch[1])
    const c = parseFloat(oklch[2])
    const hue = (parseFloat(oklch[3]) * Math.PI) / 180
    return oklchToHex(l, c, hue)
  }
  // Fall back to a neutral gray for anything satori might not parse.
  return '#374151'
}

function oklchToHex(L, C, hueRad) {
  const a = C * Math.cos(hueRad)
  const b = C * Math.sin(hueRad)
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b
  const l = l_ ** 3
  const m = m_ ** 3
  const s = s_ ** 3
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  const encode = (channel) => {
    const clamped = Math.max(0, Math.min(1, channel))
    const srgb = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055
    return Math.round(Math.max(0, Math.min(1, srgb)) * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${encode(r)}${encode(g)}${encode(bl)}`
}

function sanitizeText(value, maxLength) {
  const clean = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length <= maxLength) return clean
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`
}

function buildCardMarkup({ title, description, tags, iconName, iconColor, iconBg, meta, isSite = false }) {
  const iconSvg = renderIconSvg(iconName, iconColor)
  const iconUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString('base64')}`
  const displayTags = (tags ?? []).filter(Boolean).slice(0, 3)
  const titleSize = title.length > 72 ? 54 : title.length > 46 ? 60 : 68

  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        width: '1200px',
        height: '630px',
        background: '#0c0c11',
        color: '#fafafa',
        padding: '52px 64px 46px',
        fontFamily: 'Inter',
        position: 'relative',
        boxSizing: 'border-box',
        overflow: 'hidden',
      },
    },
    h('div', {
      style: {
        position: 'absolute',
        top: '-210px',
        right: '-130px',
        width: '620px',
        height: '620px',
        borderRadius: '310px',
        background: 'radial-gradient(circle, rgba(104,84,255,0.55), rgba(104,84,255,0))',
        zIndex: 0,
      },
    }),
    h('div', {
      style: {
        position: 'absolute',
        bottom: '-260px',
        left: '-160px',
        width: '520px',
        height: '520px',
        borderRadius: '260px',
        background: 'radial-gradient(circle, rgba(104,84,255,0.18), rgba(104,84,255,0))',
        zIndex: 0,
      },
    }),
    // Top bar
    h(
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          position: 'relative',
          zIndex: 1,
        },
      },
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: '14px' } },
        h('div', {
          style: { width: '18px', height: '18px', borderRadius: '9px', background: '#6854ff' },
        }),
        h('div', { style: { fontSize: '28px', fontWeight: 600, letterSpacing: '-0.01em' } }, SITE_TITLE),
      ),
      h('div', { style: { fontSize: '24px', color: '#a1a1aa', fontWeight: 400 } }, SITE_URL),
    ),
    // Main content
    h(
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: '34px',
          marginTop: '40px',
          flex: 1,
          position: 'relative',
          zIndex: 1,
        },
      },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 } },
        displayTags.length > 0 &&
          h(
            'div',
            { style: { display: 'flex', gap: '12px', marginBottom: '18px' } },
            displayTags.map((tag) =>
              h(
                'div',
                {
                  key: tag,
                  style: {
                    fontSize: '18px',
                    color: '#c4b5fd',
                    border: '1px solid rgba(167,139,250,0.42)',
                    background: 'rgba(104,84,255,0.14)',
                    borderRadius: '999px',
                    padding: '6px 14px',
                    lineHeight: 1.1,
                  },
                },
                `#${tag}`,
              ),
            ),
          ),
        h(
          'div',
          {
            style: {
              fontSize: `${titleSize}px`,
              fontFamily: 'Bricolage Grotesque',
              fontWeight: 800,
              lineHeight: 1.04,
              letterSpacing: '-0.025em',
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            },
          },
          title,
        ),
        description &&
          h(
            'div',
            {
              style: {
                fontSize: '24px',
                color: '#a1a1aa',
                lineHeight: 1.35,
                marginTop: '18px',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              },
            },
            description,
          ),
      ),
      h(
        'div',
        {
          style: {
            width: '156px',
            height: '156px',
            borderRadius: '32px',
            background: iconBg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            border: '1px solid rgba(255,255,255,0.12)',
          },
        },
        h('img', { src: iconUri, width: 92, height: 92 }),
      ),
    ),
    // Footer
    h(
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          fontSize: '22px',
          color: '#a1a1aa',
          position: 'relative',
          zIndex: 1,
        },
      },
      ...(meta ?? []).flatMap((item, index) => [
        ...(index > 0
          ? [
              h('div', {
                style: { width: '5px', height: '5px', borderRadius: '3px', background: '#52525b' },
              }),
            ]
          : []),
        h('div', null, item),
      ]),
    ),
  )
}

async function renderCardPng(markup, fonts) {
  const svg = await satori(markup, {
    width: 1200,
    height: 630,
    fonts,
  })
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } })
  return resvg.render().asPng()
}

export async function generateOgCards() {
  if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true })

  const inter = fs.readFileSync(path.join(FONT_DIR, 'Inter-Variable.ttf'))
  const bricolage = fs.readFileSync(path.join(FONT_DIR, 'BricolageGrotesque-Variable.ttf'))
  const fonts = [
    { name: 'Inter', data: inter, weight: 400, style: 'normal' },
    { name: 'Inter', data: inter, weight: 600, style: 'normal' },
    { name: 'Bricolage Grotesque', data: bricolage, weight: 800, style: 'normal' },
  ]

  let manifest = {}
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) ?? {}
  } catch {
    manifest = {}
  }

  const posts = []
  for (const filePath of findPostFiles().sort()) {
    const source = fs.readFileSync(filePath, 'utf8')
    const { data, body } = parseFrontmatter(source)
    if (data.draft === true) continue
    const id = postIdFor(filePath, data)
    const title = sanitizeText(data.title ?? id, 120)
    const description = sanitizeText(data.description ?? '', 140)
    const tags = Array.isArray(data.tags) ? data.tags.map((tag) => String(tag).toLowerCase()) : []
    const colors = getThumbnailColors(data)
    const minutes = getReadingMinutes(body)
    const date = formatDate(data.date)
    posts.push({
      id,
      title,
      description,
      tags,
      colors,
      date,
      minutes,
      iconName: data.thumbnailIcon || 'lucide:file-text',
      file: `${id.replace(/\//g, '--')}.png`,
    })
  }

  const nextManifest = {}
  let generated = 0
  let cached = 0

  const ensureCard = async (key, file, hash, buildMarkup) => {
    const outPath = path.join(OUTPUT_DIR, file)
    const entry = manifest[key]
    if (entry && entry.hash === hash && fs.existsSync(outPath) && entry.file === file) {
      nextManifest[key] = entry
      cached += 1
      return
    }
    const markup = buildMarkup()
    const png = await renderCardPng(markup, fonts)
    fs.writeFileSync(outPath, png)
    nextManifest[key] = { hash, file, generatedAt: new Date().toISOString() }
    generated += 1
  }

  for (const post of posts) {
    const hash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          v: TEMPLATE_VERSION,
          id: post.id,
          title: post.title,
          description: post.description,
          tags: post.tags,
          colors: post.colors,
          iconName: post.iconName,
          date: post.date,
          minutes: post.minutes,
        }),
      )
      .digest('hex')
    await ensureCard(`post:${post.id}`, post.file, hash, () =>
      buildCardMarkup({
        title: post.title,
        description: post.description,
        tags: post.tags,
        iconName: post.iconName,
        iconColor: post.colors.icon,
        iconBg: post.colors.bg,
        meta: [post.date, `${post.minutes} min read`, `${SITE_URL}/blog`].filter(Boolean),
      }),
    )
  }

  const siteHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ v: TEMPLATE_VERSION, site: SITE_TITLE, description: SITE_DESCRIPTION }))
    .digest('hex')
  await ensureCard('site', 'site.png', siteHash, () =>
    buildCardMarkup({
      title: 'Writing about software, books, movies, and everything in between.',
      description: SITE_DESCRIPTION,
      tags: ['software', 'books', 'movies', 'university'],
      iconName: 'lucide:sparkles',
      iconColor: '#312e81',
      iconBg: '#e0e7ff',
      meta: ['Sadman Hossain', 'Software engineer · Toronto', SITE_URL],
      isSite: true,
    }),
  )

  // Remove stale images for posts that no longer exist.
  for (const file of fs.readdirSync(OUTPUT_DIR)) {
    if (!file.endsWith('.png')) continue
    if (!Object.values(nextManifest).some((entry) => entry.file === file)) {
      fs.rmSync(path.join(OUTPUT_DIR, file), { force: true })
    }
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2), 'utf8')

  return { total: posts.length + 1, generated, cached, dir: OUTPUT_DIR }
}
