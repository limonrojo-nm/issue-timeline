import assert from 'node:assert/strict'
import test from 'node:test'
import { GET as list } from '../app/api/issues/route.ts'
import { GET as activity } from '../app/api/issue/activity/route.ts'

const origin = 'http://127.0.0.1:4317'
const from = '2026-11-01T00:00:00Z'
const created = '2026-11-10T12:00:00Z'
const updated = '2026-11-20T12:00:00Z'
const to = '2026-12-01T00:00:00Z'
const request = (path: string) => new Request(origin + path, { headers: { Host: '127.0.0.1:4317' } })
const range = (owner: string) => request(`/api/issues?from=${Date.parse(from)}&to=${Date.parse(to)}&owner=${owner}`)

test('GitHub paginates issues, excludes PRs, and returns status history and comments', async t => {
  const previous = process.env
  process.env = { NODE_ENV: 'test', TIMELINE_SOURCE: 'github', GITHUB_REPOSITORY: 'example/repository' }
  t.after(() => { process.env = previous })
  const user = { login: 'example-user', avatar_url: 'https://example.com/avatar' }
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const url = new URL(input)
    assert.equal(url.origin, 'https://api.github.com')
    const issue = { number: 12, title: 'Sample', created_at: created, updated_at: updated,
      closed_at: updated, state: 'closed', user, assignee: user, assignees: [user], labels: [] }
    if (url.pathname.endsWith('/issues')) {
      if (url.searchParams.get('page') === '1') return Response.json([{ ...issue, pull_request: {} }], {
        headers: { Link: '<https://api.github.com/example>; rel="next"' },
      })
      return Response.json([issue])
    }
    if (url.pathname.endsWith('/events')) return Response.json([{ event: 'closed', created_at: updated }])
    assert.match(url.pathname, /\/12\/comments$/)
    return Response.json([{ id: 1, created_at: created, body: 'Example comment', user }])
  })
  const response = await list(range(user.login))
  assert.equal(response.status, 200)
  const snapshot = await response.json()
  assert.deepEqual(snapshot.issues.map((issue: { identifier: string }) => issue.identifier), ['GH-12'])
  assert.equal(snapshot.issues[0].history[0].toState.name, 'Closed')
  assert.equal((await (await activity(request('/api/issue/activity?id=GH-12'))).json()).events[0].body, 'Example comment')
})

test('Jira returns workflow transitions and scopes comments to the configured project', async t => {
  const previous = process.env
  process.env = { NODE_ENV: 'test', TIMELINE_SOURCE: 'jira', JIRA_BASE_URL: 'https://test.atlassian.net',
    JIRA_PROJECT_KEY: 'TEAM_A', JIRA_EMAIL: 'example@example.com', JIRA_API_TOKEN: 'fixture' }
  t.after(() => { process.env = previous })
  const user = { accountId: '123:456', displayName: 'Example User' }
  const todo = { name: 'To Do', statusCategory: { key: 'new' } }
  const done = { name: 'Done', statusCategory: { key: 'done' } }
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const url = new URL(input)
    assert.equal(url.origin, 'https://test.atlassian.net')
    const path = url.pathname
    if (path.endsWith('/myself')) return Response.json(user)
    if (path.endsWith('/statuses')) return Response.json([{ statuses: [todo, done] }])
    if (path.endsWith('/search/jql')) return Response.json({ issues: [{ key: 'TEAM_A-5', fields: {
      summary: 'Sample', created, updated, resolutiondate: updated, status: done, creator: user,
      assignee: user, project: { id: '1', name: 'Sample project' }, labels: ['bug'],
    } }] })
    if (path.endsWith('/changelog')) return Response.json({ total: 1, values: [{ id: '1', created: updated,
      items: [{ field: 'status', fromString: todo.name, toString: done.name }],
    }] })
    assert.match(path, /\/TEAM_A-5\/comment$/)
    return Response.json({ total: 1, comments: [{ id: '1', created, body: {
      type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Example comment' }] }],
    } }] })
  })
  const response = await list(range(user.accountId))
  assert.equal(response.status, 200)
  const { issues } = await response.json()
  assert.equal(issues[0].history[0].toState.type, 'completed')
  assert.equal((await activity(request('/api/issue/activity?id=OTHER-5'))).status, 404)
  assert.equal((await (await activity(request('/api/issue/activity?id=TEAM_A-5'))).json()).events[0].body, 'Example comment')
})
