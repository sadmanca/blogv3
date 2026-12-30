import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const setCache = new Map()

function readJsonIconSet(packageName) {
  try {
    const resolved = require.resolve(`${packageName}/icons.json`)
    return JSON.parse(fs.readFileSync(resolved, 'utf8'))
  } catch {
    try {
      const resolved = require.resolve(`${packageName}/icons.json`, { paths: [process.cwd()] })
      return JSON.parse(fs.readFileSync(resolved, 'utf8'))
    } catch {
      return null
    }
  }
}

function readTablerIconSet() {
  // @iconify-icons/tabler ships one module per icon rather than icons.json.
  const dir = path.resolve('node_modules', '@iconify-icons', 'tabler')
  if (!fs.existsSync(dir)) return null
  const icons = {}
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.js')) continue
    const name = file.slice(0, -3)
    try {
      const mod = require(path.join(dir, file))
      const icon = mod?.default ?? mod
      if (icon?.body) icons[name] = icon
    } catch {
      // ignore unreadable icon modules
    }
  }
  return { width: 24, height: 24, icons }
}

function getSet(prefix) {
  if (setCache.has(prefix)) return setCache.get(prefix)
  let set = null
  if (prefix === 'lucide') set = readJsonIconSet('@iconify-json/lucide')
  else if (prefix === 'simple-icons') set = readJsonIconSet('@iconify-json/simple-icons')
  else if (prefix === 'clarity') set = readJsonIconSet('@iconify-json/clarity')
  else if (prefix === 'tabler') set = readTablerIconSet()
  else set = readJsonIconSet(`@iconify-json/${prefix}`)
  setCache.set(prefix, set)
  return set
}

/**
 * Look up an Iconify icon name (e.g. "lucide:file-text") and return its raw
 * body + dimensions. Falls back to lucide:file-text when unknown.
 */
export function lookupIcon(iconName, fallback = 'lucide:file-text') {
  const candidates = [iconName, fallback].filter(Boolean)
  for (const candidate of candidates) {
    const separator = candidate.indexOf(':')
    if (separator === -1) continue
    const prefix = candidate.slice(0, separator)
    const name = candidate.slice(separator + 1)
    const set = getSet(prefix)
    if (!set?.icons) continue
    const icon = set.icons[name]
    if (!icon?.body) continue
    return {
      body: icon.body,
      width: icon.width ?? set.width ?? 24,
      height: icon.height ?? set.height ?? 24,
      left: icon.left ?? set.left ?? 0,
      top: icon.top ?? set.top ?? 0,
    }
  }
  // Last resort: an empty box so callers never throw.
  return { body: '', width: 24, height: 24, left: 0, top: 0 }
}

export function renderIconSvg(iconName, color = 'currentColor', fallback = 'lucide:file-text') {
  const icon = lookupIcon(iconName, fallback)
  const body = color === 'currentColor' ? icon.body : icon.body.replace(/currentColor/g, color)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${icon.width}" height="${icon.height}" viewBox="${icon.left} ${icon.top} ${icon.width} ${icon.height}">${body}</svg>`
}

export function renderIconDataUri(iconName, color, fallback = 'lucide:file-text') {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderIconSvg(iconName, color, fallback))}`
}
