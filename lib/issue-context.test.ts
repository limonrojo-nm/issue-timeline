import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { GET } from '../app/api/issue/context/route.ts'

test('serves only the selected issue and language from the configured folder', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'issue-context-'))
  const previous = process.env.TIMELINE_CONTEXT_DIR
  const request = (id = 'ENG-12', lang = 'en', site = 'same-origin') => GET(new Request(
    `http://127.0.0.1:4317/api/issue/context?${new URLSearchParams({ id, lang })}`,
    { headers: { host: '127.0.0.1:4317', 'sec-fetch-site': site } },
  ))
  try {
    delete process.env.TIMELINE_CONTEXT_DIR
    assert.deepEqual(await (await request()).json(), { configured: false })
    process.env.TIMELINE_CONTEXT_DIR = directory
    await writeFile(join(directory, 'eng-12.md'), '# Context')
    await writeFile(join(directory, 'eng-12.es.md'), '# Contexto')
    await symlink(join(directory, 'eng-12.md'), join(directory, 'eng-13.en.md'))

    const english = await request()
    assert.equal(english.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await english.json(), { markdown: '# Context' })
    assert.deepEqual(await (await request('ENG-12', 'es')).json(), { markdown: '# Contexto' })
    await writeFile(join(directory, 'eng-12.en.md'), '# English')
    assert.deepEqual(await (await request()).json(), { markdown: '# English' })
    assert.deepEqual(await (await request('ENG-14')).json(), { missing: true })
    assert.equal((await request('../ENG-12')).status, 400)
    assert.equal((await request('ENG-12', '../md')).status, 400)
    assert.equal((await request('ENG-12', 'en', 'cross-site')).status, 403)
    assert.equal((await request('ENG-13')).status, 500)
    await mkdir(join(directory, 'eng-12'))
    await writeFile(join(directory, 'eng-12', 'eng-12.en.md'), '# Nested')
    assert.deepEqual(await (await request()).json(), { markdown: '# Nested' })
    assert.deepEqual(await (await request('ENG-12', 'es')).json(), { markdown: '# Contexto' })
    await symlink(directory, join(directory, 'eng-15'))
    assert.equal((await request('ENG-15')).status, 500)
  } finally {
    if (previous === undefined) delete process.env.TIMELINE_CONTEXT_DIR
    else process.env.TIMELINE_CONTEXT_DIR = previous
    await rm(directory, { recursive: true, force: true })
  }
})
