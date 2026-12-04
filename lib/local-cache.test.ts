import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { localCache } from './local-cache.ts'

test('reuses fresh disk data, bypasses on reload and isolates credentials', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'timeline-cache-test-'))
  const names = ['TIMELINE_CACHE_DIR', 'LINEAR_API_KEY'] as const
  const previous = names.map(name => process.env[name])
  t.after(async () => {
    for (const [index, name] of names.entries()) {
      const value = previous[index]
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    await rm(dir, { recursive: true, force: true })
  })
  process.env.TIMELINE_CACHE_DIR = dir
  process.env.LINEAR_API_KEY = 'test-account-one'
  const load = localCache<number>('test', 60_000, 2)
  const readAgain = () => localCache<number>('test', 60_000, 2)
  let calls = 0
  const fetch = async () => ++calls
  assert.deepEqual(await Promise.all([load('range', fetch), load('range', fetch)]), [1, 1])
  assert.equal(await readAgain()('range', fetch), 1)
  assert.equal(await readAgain()('range', fetch, true), 2)
  process.env.LINEAR_API_KEY = 'test-account-two'
  assert.equal(await load('range', fetch), 3)
})
