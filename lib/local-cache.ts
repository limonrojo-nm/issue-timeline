import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

type Entry<T> = { value: T; expires: number }
const hash = (value: string) => createHash('sha256').update(value).digest('hex')

function cacheDirectory(bucket: string) {
  const credential = process.env.LINEAR_API_KEY?.trim()
  if (!credential) return
  const root = process.env.TIMELINE_CACHE_DIR || (process.platform === 'darwin'
    ? join(homedir(), 'Library', 'Caches', 'Issue Timeline')
    : join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'issue-timeline'))
  const scope = hash(JSON.stringify([credential, process.env.GITHUB_TOKEN || '', process.env.LINEAR_TEAM_KEY || '']))
  return join(root, 'v1', scope, bucket)
}

async function readEntry<T>(file: string) {
  try {
    const entry: Entry<T> = JSON.parse(await readFile(file, 'utf8'))
    if (entry.expires > Date.now() && 'value' in entry) return entry
  } catch {}
}

async function saveEntry<T>(directory: string, file: string, entry: Entry<T>, limit: number) {
  const temporary = join(directory, `.${randomUUID()}.tmp`)
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 })
    await writeFile(temporary, JSON.stringify(entry), { flag: 'wx', mode: 0o600 })
    await rename(temporary, file)
    const names = (await readdir(directory)).filter(name => /^[a-f0-9]{64}\.json$/.test(name))
    if (names.length > limit) {
      const files = await Promise.all(names.map(async name => {
        const path = join(directory, name)
        return { path, modified: (await stat(path)).mtimeMs }
      }))
      files.sort((a, b) => b.modified - a.modified)
      await Promise.all(files.slice(limit).map(({ path }) => rm(path, { force: true })))
    }
  } catch {
    await rm(temporary, { force: true }).catch(() => {})
  }
}

export function localCache<T>(bucket: string, ttl: number, limit: number, persist = true) {
  const memory = new Map<string, Entry<T>>()
  const pending = new Map<string, Promise<T>>()

  return function load(key: string, fetchValue: () => Promise<T>, refresh = false) {
    const directory = persist ? cacheDirectory(bucket) : undefined
    const memoryKey = `${directory || ''}/${key}`
    const file = directory && join(directory, `${hash(key)}.json`)
    const cached = memory.get(memoryKey)
    if (!refresh && cached && cached.expires > Date.now()) return Promise.resolve(cached.value)
    const existing = pending.get(memoryKey)
    if (existing) return existing

    const request = (async () => {
      let entry = !refresh && file ? await readEntry<T>(file) : undefined
      if (!entry) {
        entry = { value: await fetchValue(), expires: Date.now() + ttl }
        if (directory && file) await saveEntry(directory, file, entry, limit)
      }
      memory.delete(memoryKey)
      memory.set(memoryKey, entry)
      if (memory.size > limit) {
        const oldest = memory.keys().next()
        if (!oldest.done) memory.delete(oldest.value)
      }
      return entry.value
    })().finally(() => { pending.delete(memoryKey) })

    pending.set(memoryKey, request)
    return request
  }
}
