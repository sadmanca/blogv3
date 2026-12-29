import fs from 'node:fs'
import path from 'node:path'
import { Transformer, ResizeFit } from '@napi-rs/image'

const SRC_DIR = path.resolve('src')
const OUTPUT_PATH = path.resolve('src/generated/lqip-map.json')
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif'])
const LQIP_WIDTH = 24
const LQIP_QUALITY = 45

function findImages(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      findImages(fullPath, results)
    } else if (entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      results.push(fullPath)
    }
  }
  return results
}

export async function generateLqipMap() {
  const files = findImages(SRC_DIR).sort()
  const map = {}
  let generated = 0
  let failed = 0

  for (const file of files) {
    const relative = path.relative(process.cwd(), file).replace(/\\/g, '/')
    try {
      const input = fs.readFileSync(file)
      const buffer = await new Transformer(input)
        .resize({ width: LQIP_WIDTH, height: LQIP_WIDTH, fit: ResizeFit.Inside })
        .webp(LQIP_QUALITY)
      map[relative] = `data:image/webp;base64,${buffer.toString('base64')}`
      generated++
    } catch {
      failed++
    }
  }

  const sorted = Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)))
  const json = JSON.stringify(sorted)
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true })
  const existing = fs.existsSync(OUTPUT_PATH) ? fs.readFileSync(OUTPUT_PATH, 'utf8') : null
  if (existing !== json) fs.writeFileSync(OUTPUT_PATH, json, 'utf8')

  return { generated, failed, path: OUTPUT_PATH }
}
