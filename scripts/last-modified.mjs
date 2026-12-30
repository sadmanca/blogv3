import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function parseSlug(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!match) return null
  const slugLine = match[1].match(/^slug:\s*(.+?)\s*$/m)
  if (!slugLine) return null
  return slugLine[1].trim().replace(/^['"]|['"]$/g, '') || null
}

function isShallowRepo(root) {
  try {
    const out = execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return out === 'true'
  } catch {
    return true
  }
}

function getLastCommit(root, relPath) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cI|%h', '--', relPath], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    if (!out) return { updated: null, commit: null }
    const [updated, commit] = out.split('|')
    return { updated: updated || null, commit: commit || null }
  } catch {
    return { updated: null, commit: null }
  }
}

/**
 * Build a map of blog post id -> source path + GitHub edit link + last git
 * commit date/sha. Written to src/generated/last-modified.json (gitignored)
 * during astro:config:setup. Shallow clones (e.g. some CI setups) omit the
 * commit info rather than showing misleading dates.
 */
export function generateLastModified(root = PROJECT_ROOT) {
  const blogRoot = path.join(root, 'src', 'content', 'blog')
  const outPath = path.join(root, 'src', 'generated', 'last-modified.json')
  const shallow = isShallowRepo(root)
  const result = {}

  function walk(dir) {
    if (!fs.existsSync(dir)) return
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(fullPath)
        continue
      }
      if (entry.name !== 'index.mdx' && entry.name !== 'index.md') continue
      const text = fs.readFileSync(fullPath, 'utf8')
      const relativeDir = path.relative(blogRoot, path.dirname(fullPath))
      const parts = relativeDir.split(path.sep).filter(Boolean)
      if (parts.length === 0) continue
      const folderName = parts[parts.length - 1]
      const id = parseSlug(text) ?? folderName.replace(/^\d{4}-\d{2}-\d{2}-/, '')
      if (!id) continue
      const relPath = path.relative(root, fullPath).replaceAll('\\', '/')
      const gitInfo = shallow ? { updated: null, commit: null } : getLastCommit(root, relPath)
      result[id] = {
        path: relPath,
        githubUrl: `https://github.com/sadmanca/blogv3/blob/main/${relPath}`,
        editUrl: `https://github.com/sadmanca/blogv3/edit/main/${relPath}`,
        updated: gitInfo.updated,
        commit: gitInfo.commit,
      }
    }
  }

  walk(blogRoot)
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8')
  return { total: Object.keys(result).length, shallow }
}
