import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demo } from './demo.ts'
import { searchIssues } from './issue-search.ts'

test('search keeps excluded matches separate until the query is cleared', () => {
  const [first, second] = demo.issues
  const search = (term: string) => searchIssues([first, second], term, issue => issue === first)
  assert.deepEqual(search(' demo-21 '), { matches: [first, second], outside: new Set([second]) })
  assert.deepEqual(search('NOTIFICATION').matches, [second])
  assert.deepEqual(search('  '), { matches: [first], outside: new Set() })
})
