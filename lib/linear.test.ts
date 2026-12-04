import assert from 'node:assert/strict'
import test from 'node:test'
import { loadIssues } from './linear.ts'

test('paginates issues and history and labels attachment dates accurately', async t => {
  const team = process.env.LINEAR_TEAM_KEY
  process.env.LINEAR_TEAM_KEY = 'DEMO'
  t.after(() => {
    if (team === undefined) delete process.env.LINEAR_TEAM_KEY
    else process.env.LINEAR_TEAM_KEY = team
  })
  const token = process.env.GITHUB_TOKEN
  delete process.env.GITHUB_TOKEN
  t.after(() => { if (token !== undefined) process.env.GITHUB_TOKEN = token })
  const connection = (nodes: unknown[], endCursor: string | null = null) => ({
    nodes, pageInfo: { endCursor, hasNextPage: Boolean(endCursor) },
  })
  const issue = {
    identifier: 'DEMO-1',
    labels: connection([{ id: 'label', name: 'Improvement', color: '#a78bfa' }]),
    history: connection([{ createdAt: '2026-11-01' }], 'history-next'),
    attachments: connection([
      { url: 'https://github.com/example/project/pull/1', createdAt: '2026-11-03' },
      { url: 'https://github.com/example/project/pull/2', createdAt: '2026-11-03',
        metadata: { createdAt: '2026-11-02' } },
    ]),
  }
  const fetch = t.mock.method(globalThis, 'fetch', async (_url: RequestInfo | URL, init?: RequestInit)  => {
    const { query, variables } = JSON.parse(String(init?.body))
    if (query.includes('query DashboardOwner')) {
      return Response.json({ data: { viewer: { id: 'viewer-id' }, team: { members: connection([]) } } })
    }
    if (query.includes('query Detail')) {
      assert.equal(variables.after, 'history-next')
      return Response.json({ data: { issue: { history: connection([{ createdAt: '2026-11-02' }]) } } })
    }
    assert.match(query, /labels\(first: 10\)/)
    assert.deepEqual(variables.filter.assignee, { id: { eq: 'viewer-id' } })
    assert.deepEqual(variables.filter.or, ['createdAt', 'startedAt', 'completedAt', 'canceledAt', 'updatedAt']
      .map(field => ({ [field]: { gte: '2026-11-01', lte: '2026-12-01' } })))
    const issues = variables.after
      ? connection([{ ...issue, identifier: 'DEMO-2', history: connection([]) }])
      : connection([issue], 'issues-next')
    return Response.json({ data: { viewer: { id: 'me' }, issues } })
  })

  const [result, concurrent] = await Promise.all([loadIssues('2026-11-01', '2026-12-01'), loadIssues('2026-11-01', '2026-12-01')])
  assert.equal(result, concurrent)
  assert.equal(await loadIssues('2026-11-01', '2026-12-01'), result)
  assert.equal(fetch.mock.callCount(), 4)
  assert.equal(result.viewer, 'viewer-id')
  assert.equal(result.issues.length, 2)
  assert.equal(result.issues[0].history.length, 2)
  assert.deepEqual(result.issues[0].labels, issue.labels.nodes)
  assert.deepEqual(result.issues[0].pullRequests.map(({ label, at }) => [label, at]), [
    ['PR linked', '2026-11-03'],
    ['PR opened', '2026-11-02'],
  ])
})
