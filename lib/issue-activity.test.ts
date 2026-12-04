import assert from 'node:assert/strict'
import test from 'node:test'
import { activityFromChanges } from './issue-activity.ts'

test('adds Linear comments and important changes without duplicating status entries', () => {
  const at = '2026-11-03T12:00:00.000Z'
  const events = activityFromChanges([
    { id: 'status', createdAt: at },
    { id: 'change', createdAt: at, fromAssigneeId: 'old', toPriority: 0, toDueDate: '2026-11-06', archived: false },
  ], [{ id: 'comment', createdAt: at, body: '**Ready**', url: 'https://linear.app/example/issue/DEMO-100#comment-1',
    user: { name: 'Reviewer' } }])
  assert.deepEqual(events.map(event => [event.label, event.summary]), [
    ['Assignee changed', 'Unassigned'], ['Priority changed', 'No priority'], ['Due date changed', '2026-11-06'],
    ['Unarchived', undefined], ['Comment', undefined],
  ])
  assert.equal(events.at(-1)?.body, '**Ready**')
  assert.equal(events.at(-1)?.person?.name, 'Reviewer')
})
