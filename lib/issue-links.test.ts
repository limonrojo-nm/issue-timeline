import assert from 'node:assert/strict'
import test from 'node:test'
import { loadIssueLinks } from './issue-links.ts'

test('loads both directions of Linear relationships and follows their pagination', async t => {
  const ticket = (identifier: string) => ({
    identifier, title: identifier, url: `https://linear.app/example/issue/${identifier}`,
    state: { name: 'In Progress', color: '#ff0' },
  })
  const page = (nodes: unknown[], endCursor = '') => ({
    nodes, pageInfo: { endCursor, hasNextPage: Boolean(endCursor) },
  })
  const blocking = { type: 'blocks', ticket: ticket('DEMO-2') }
  t.mock.method(globalThis, 'fetch', async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { query, variables } = JSON.parse(String(init?.body))
    if (variables.after) {
      assert.equal(variables.after, 'next')
      assert.match(query, /page: inverseRelations/)
      return Response.json({ data: { issue: { page: page([blocking]) } } })
    }
    assert.match(query, /inverseRelations[^}]+\} nodes \{ type ticket: issue/)
    assert.match(query, /relations[^}]+\} nodes \{ type ticket: relatedIssue/)
    return Response.json({ data: { issue: {
      parent: ticket('DEMO-3'), children: page([ticket('DEMO-4')]),
      relations: page([{ type: 'related', ticket: ticket('DEMO-5') }]),
      inverseRelations: page([{ type: 'related', ticket: ticket('DEMO-5') }], 'next'),
    } } })
  })
  assert.deepEqual((await loadIssueLinks('DEMO-1')).map(({ kind, identifier }) => [kind, identifier]), [
    ['Related', 'DEMO-5'], ['Blocked by', 'DEMO-2'], ['Parent', 'DEMO-3'], ['Sub-issue', 'DEMO-4'],
  ])
})
