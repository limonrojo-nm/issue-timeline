import assert from 'node:assert/strict'
import test from 'node:test'
import { focusIdentifiers } from './today.ts'
import { notionMarkdown } from './today-notion.ts'

test('reads active Focus tickets, including unfinished subtasks', () => {
  const markdown = [
    '## Focus',
    '- [x] GOV-10',
    '  - [ ] Check implementation',
    '- [ ] [GOV-20](https://example.com) and GOV-30',
    '- [x] GOV-40',
    '- [ ] GOV-20 again',
    '## Pending on me',
    '- [ ] GOV-50',
  ].join('\n')
  assert.deepEqual(focusIdentifiers(markdown), ['GOV-10', 'GOV-20', 'GOV-30'])
})

test('exports the fetched date without losing Focus checkboxes', () => {
  const id = '00000000000000000000000000000000'
  const title = 'GovUS Today – 2026-12-08'
  const raw = JSON.stringify({
    title, url: `https://app.notion.com/p/${id}`,
    text: '<content>\n## Focus\n\n- [ ] GOV-20 — check <code>main</code>\n</content>',
  })
  const markdown = notionMarkdown(raw, title, id)
  assert.match(markdown, /check `main`/)
  assert.deepEqual(focusIdentifiers(markdown), ['GOV-20'])
  assert.throws(() => notionMarkdown(raw, 'GovUS Today – 2026-12-09', id))
})
