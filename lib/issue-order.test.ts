import assert from 'node:assert/strict'
import test from 'node:test'
import { demo } from './demo.ts'
import { orderIssues } from './issue-order.ts'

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
