import test from 'node:test'
import assert from 'node:assert/strict'
import { timeline } from './timeline.ts'
import { demo } from './demo.ts'

test('starts at creation and changes fill when work begins', () => {
  const issue = demo.issues[0]
  const segments = timeline({ ...issue, history: [...issue.history].reverse() })
  assert.equal(segments[0].at, issue.createdAt)
  assert.deepEqual(segments.map(segment => segment.started), [false, true, true])
  assert.equal(segments[2].state?.name, 'In Review')
})

test('unstarted issue remains faint', () => {
  assert.deepEqual(timeline(demo.issues[3]).map(segment => segment.started), [false])
})
