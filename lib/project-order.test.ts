import assert from 'node:assert/strict'
import test from 'node:test'
import { moveProject, orderProjects } from './project-order.ts'

test('preserves hidden project positions while reordering visible groups', () => {
  const saved = ['a', 'hidden', 'b']
  const visible = ['b', 'a', 'c']
  assert.deepEqual(orderProjects(saved, visible), ['a', 'b', 'c'])
  assert.deepEqual(moveProject(saved, visible, 'c', 'a', false), ['c', 'a', 'hidden', 'b'])
  assert.deepEqual(moveProject(saved, visible, 'a', 'b', true), ['hidden', 'b', 'a', 'c'])
})
