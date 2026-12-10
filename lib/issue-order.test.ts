import assert from 'node:assert/strict'
import test from 'node:test'
import { demo } from './demo.ts'
import { issuePreferenceKey, orderByEmphasis, orderIssues } from './issue-order.ts'

test('orders urgent issues before unprioritized issues without changing the input', () => {
  const first = { ...demo.issues[0], identifier: 'DEMO-1', priority: 0 }
  const second = { ...demo.issues[1], identifier: 'DEMO-2', priority: 1 }
  const third = { ...demo.issues[2], identifier: 'DEMO-3', priority: 2 }
  const issues = [first, third, second]
  assert.deepEqual(orderIssues(issues, 'priority'), [second, third, first])
  assert.deepEqual(issues, [first, third, second])
})

test('sorts ticket numbers numerically in both directions', () => {
  const two = { ...demo.issues[0], identifier: 'DEMO-2' }
  const ten = { ...demo.issues[1], identifier: 'DEMO-10' }
  assert.deepEqual(orderIssues([ten, two], 'number-asc'), [two, ten])
  assert.deepEqual(orderIssues([two, ten], 'number-desc'), [ten, two])
})

test('moves de-emphasized issues to the end in their existing sort order', () => {
  const issues = demo.issues.slice(0, 4)
  const sorted = orderIssues(issues, 'number-desc')
  const muted = new Set([issuePreferenceKey(sorted[0]), issuePreferenceKey(sorted[2])])
  assert.deepEqual(orderByEmphasis(sorted, muted), [sorted[1], sorted[3], sorted[0], sorted[2]])
  assert.deepEqual(orderByEmphasis(sorted.slice(0, 2), muted), [sorted[1], sorted[0]])
  assert.deepEqual(orderByEmphasis(sorted, new Set()), sorted)
  const today = new Set([sorted[2].identifier, sorted[3].identifier])
  assert.deepEqual(orderByEmphasis(sorted, muted, today), [sorted[3], sorted[1], sorted[2], sorted[0]])
  const sameId = { ...sorted[0], url: 'https://example.com/other/issue' }
  assert.notEqual(issuePreferenceKey(sameId), issuePreferenceKey(sorted[0]))
})
