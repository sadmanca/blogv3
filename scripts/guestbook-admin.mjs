#!/usr/bin/env node
/**
 * Guestbook moderation CLI (talks directly to the shared Cloudflare KV
 * namespace through the local `cf` CLI).
 *
 *   node scripts/guestbook-admin.mjs list
 *   node scripts/guestbook-admin.mjs show <id>
 *   node scripts/guestbook-admin.mjs pin <id> | unpin <id>
 *   node scripts/guestbook-admin.mjs hide <id> | unhide <id>
 *   node scripts/guestbook-admin.mjs reply <id> <text...>
 *   node scripts/guestbook-admin.mjs unreply <id>
 *   node scripts/guestbook-admin.mjs delete <id>
 *   node scripts/guestbook-admin.mjs country <id> <CC|none>
 *   node scripts/guestbook-admin.mjs seed [--force]
 */
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadDotEnv, resolveKvNamespaceId } from './lib/trakt-auth.mjs'

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ENTRY_PREFIX = 'guestbook:v1:entry:'
const WELCOME_ID = 'welcome01'

function stripAnsi(text) {
  return String(text ?? '').replace(/\u001b\[[0-9;]*m/g, '')
}

function cfCommand() {
  const localCf = path.join(PROJECT_ROOT, 'node_modules', 'cf', 'bin', 'cf')
  if (fs.existsSync(localCf)) return { command: process.execPath, args: [localCf] }
  return { command: process.platform === 'win32' ? 'cf.cmd' : 'cf', args: [] }
}

function runCf(args) {
  const { command, args: prefixArgs } = cfCommand()
  return new Promise((resolve) => {
    execFile(
      command,
      [...prefixArgs, ...args],
      {
        cwd: PROJECT_ROOT,
        env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
        windowsHide: true,
        timeout: 60_000,
        maxBuffer: 20 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        resolve({ ok: !error, code: error?.code ?? 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
      },
    )
  })
}

function parseJsonOutput(text) {
  const cleaned = stripAnsi(text).trim()
  if (!cleaned) return null
  const starts = [cleaned.indexOf('['), cleaned.indexOf('{')].filter((index) => index !== -1)
  if (starts.length === 0) return null
  const start = Math.min(...starts)
  const end = Math.max(cleaned.lastIndexOf(']'), cleaned.lastIndexOf('}'))
  return JSON.parse(cleaned.slice(start, end + 1))
}

async function getNamespaceId() {
  loadDotEnv()
  return resolveKvNamespaceId({ namespaceId: process.env.TRAKT_KV_NAMESPACE_ID || undefined })
}

async function listKeys(namespaceId, prefix) {
  const keys = []
  let cursor
  for (let page = 0; page < 20; page += 1) {
    const args = ['kv', 'keys', 'list', '--namespace-id', namespaceId, '--prefix', prefix, '--limit', '1000']
    if (cursor) args.push('--cursor', cursor)
    const res = await runCf(args)
    if (!res.ok) {
      throw new Error(`cf kv keys list failed: ${stripAnsi(res.stderr || res.stdout).slice(0, 600)}`)
    }
    const parsed = parseJsonOutput(res.stdout)
    const items = Array.isArray(parsed) ? parsed : parsed?.result ?? parsed?.keys ?? []
    for (const item of items) keys.push(typeof item === 'string' ? item : item.name)
    const cursorValue = parsed?.result_info?.cursor ?? parsed?.cursor
    if (!cursorValue || items.length < 1000) break
    cursor = cursorValue
  }
  return keys
}

async function getEntry(namespaceId, id) {
  const key = `${ENTRY_PREFIX}${id}`
  const res = await runCf(['kv', 'keys', 'get', key, '--namespace-id', namespaceId, '--text'])
  if (!res.ok) {
    const details = stripAnsi(`${res.stderr}\n${res.stdout}`)
    if (/404|not found/i.test(details)) return null
    throw new Error(`cf kv get failed: ${details.slice(0, 500)}`)
  }
  const raw = res.stdout.trim()
  if (!raw) return null
  return JSON.parse(raw)
}

async function putEntry(namespaceId, entry) {
  const key = `${ENTRY_PREFIX}${entry.id}`
  const res = await runCf(['kv', 'keys', 'put', key, '--namespace-id', namespaceId, '--body', JSON.stringify(entry)])
  if (!res.ok) {
    throw new Error(`cf kv put failed: ${stripAnsi(res.stderr || res.stdout).slice(0, 500)}`)
  }
}

async function deleteEntry(namespaceId, id) {
  const key = `${ENTRY_PREFIX}${id}`
  const res = await runCf(['kv', 'keys', 'delete', key, '--namespace-id', namespaceId, '--force'])
  if (!res.ok) {
    throw new Error(`cf kv delete failed: ${stripAnsi(res.stderr || res.stdout).slice(0, 500)}`)
  }
}

async function loadAllEntries(namespaceId) {
  const keys = await listKeys(namespaceId, ENTRY_PREFIX)
  const entries = []
  for (const key of keys) {
    const id = key.slice(ENTRY_PREFIX.length)
    try {
      const entry = await getEntry(namespaceId, id)
      if (entry) entries.push(entry)
    } catch (error) {
      console.warn(`Could not read ${id}: ${error.message}`)
    }
  }
  entries.sort((a, b) => new Date(b.createdAt).valueOf() - new Date(a.createdAt).valueOf())
  return entries
}

function usage() {
  console.log(`Guestbook admin

Usage:
  node scripts/guestbook-admin.mjs list
  node scripts/guestbook-admin.mjs show <id>
  node scripts/guestbook-admin.mjs pin <id>
  node scripts/guestbook-admin.mjs unpin <id>
  node scripts/guestbook-admin.mjs country <id> <CC|none>
  node scripts/guestbook-admin.mjs hide <id>
  node scripts/guestbook-admin.mjs unhide <id>
  node scripts/guestbook-admin.mjs reply <id> <text...>
  node scripts/guestbook-admin.mjs unreply <id>
  node scripts/guestbook-admin.mjs delete <id>
  node scripts/guestbook-admin.mjs seed [--force]
`)
}

function requireId(args) {
  const id = args[0]
  if (!id || !/^[a-z0-9]{4,24}$/.test(id)) {
    console.error('Provide a valid entry id (lowercase letters/numbers).')
    process.exit(1)
  }
  return id
}

function reactionsLabel(entry) {
  const reactions = entry.reactions ?? {}
  return Object.entries(reactions)
    .filter(([, count]) => Number(count) > 0)
    .map(([key, count]) => `${key}:${count}`)
    .join(' ')
}

async function main() {
  const [command, ...args] = process.argv.slice(2)
  if (!command || command === '--help' || command === '-h') {
    usage()
    return
  }
  const namespaceId = await getNamespaceId()

  if (command === 'list') {
    const entries = await loadAllEntries(namespaceId)
    if (entries.length === 0) {
      console.log('No guestbook entries yet.')
      return
    }
    for (const entry of entries) {
      const flags = [
        entry.status === 'hidden' ? 'HIDDEN' : 'published',
        entry.pinned ? 'PINNED' : '',
      ]
        .filter(Boolean)
        .join(' ')
      const excerpt = String(entry.message ?? '').replace(/\s+/g, ' ').slice(0, 72)
      console.log(
        `${entry.id}  [${flags}]  ${entry.createdAt}  ${entry.name}${entry.location ? ` (${entry.location})` : ''}${entry.country ? ` [${entry.country}]` : ''}  ${reactionsLabel(entry) || '-'}  “${excerpt}${excerpt.length >= 72 ? '…' : ''}”`,
      )
    }
    return
  }

  if (command === 'show') {
    const id = requireId(args)
    const entry = await getEntry(namespaceId, id)
    if (!entry) {
      console.error(`Entry ${id} not found.`)
      process.exit(1)
    }
    console.log(JSON.stringify(entry, null, 2))
    return
  }

  if (command === 'seed') {
    const force = args.includes('--force')
    const existing = await getEntry(namespaceId, WELCOME_ID)
    if (existing && !force) {
      console.log(`Welcome entry already exists (${WELCOME_ID}); use --force to overwrite.`)
      return
    }
    const entry = {
      id: WELCOME_ID,
      createdAt: new Date().toISOString(),
      name: 'Sadman',
      website: 'https://sadman.ca',
      location: 'Toronto, Canada',
      country: 'CA',
      currently: 'Building this guestbook',
      message:
        "Welcome to my corner of the internet! Sign the visitor passport, pick an emblem, and leave a note about what brought you here. Be kind, be curious, and don't forget to collect some stickers.",
      emblem: 'code',
      ink: 'violet',
      seed: 20261229,
      pinned: true,
      status: 'published',
      reactions: { sparkle: 3, heart: 2, coffee: 1 },
      reply: null,
    }
    await putEntry(namespaceId, entry)
    console.log(`Wrote welcome entry ${WELCOME_ID}.`)
    return
  }

  if (command === 'delete') {
    const id = requireId(args)
    await deleteEntry(namespaceId, id)
    console.log(`Deleted entry ${id}.`)
    return
  }

  const id = requireId(args)
  const entry = await getEntry(namespaceId, id)
  if (!entry) {
    console.error(`Entry ${id} not found.`)
    process.exit(1)
  }

  if (command === 'country') {
    const code = (args[1] ?? '').trim().toUpperCase()
    if (code && !/^[A-Z]{2}$/.test(code)) {
      console.error('Provide a 2-letter country code: country <id> <CC|none>')
      process.exit(1)
    }
    entry.country = code && code !== 'NONE' ? code : null
    await putEntry(namespaceId, entry)
    console.log(entry.country ? `Set country of ${id} to ${entry.country}.` : `Cleared country of ${id}.`)
    return
  }

  if (command === 'pin' || command === 'unpin') {
    entry.pinned = command === 'pin'
    await putEntry(namespaceId, entry)
    console.log(`${entry.pinned ? 'Pinned' : 'Unpinned'} ${id}.`)
    return
  }
  if (command === 'hide' || command === 'unhide') {
    entry.status = command === 'hide' ? 'hidden' : 'published'
    await putEntry(namespaceId, entry)
    console.log(`${entry.status === 'hidden' ? 'Hidden' : 'Published'} ${id}.`)
    return
  }
  if (command === 'reply') {
    const text = args.slice(1).join(' ').trim()
    if (!text) {
      console.error('Provide reply text: reply <id> <text...>')
      process.exit(1)
    }
    entry.reply = { text: text.slice(0, 500), updatedAt: new Date().toISOString() }
    await putEntry(namespaceId, entry)
    console.log(`Added reply to ${id}.`)
    return
  }
  if (command === 'unreply') {
    entry.reply = null
    await putEntry(namespaceId, entry)
    console.log(`Removed reply from ${id}.`)
    return
  }

  console.error(`Unknown command: ${command}`)
  usage()
  process.exit(1)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
