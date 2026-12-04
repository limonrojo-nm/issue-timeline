import assert from 'node:assert/strict'
import test from 'node:test'
import { demo } from './demo.ts'
import { pullRequest, resolvePullRequestDetails } from './pull-requests.ts'

test('looks up each linked PR once and preserves attachment dates when GitHub has no result', async t => {
  const formerToken = process.env.GITHUB_TOKEN
  process.env.GITHUB_TOKEN = 'test-token'
  t.after(() => {
    if (formerToken === undefined) delete process.env.GITHUB_TOKEN
    else process.env.GITHUB_TOKEN = formerToken
  })

  const at = '2026-11-03T12:00:00.000Z'
  const opened = '2026-11-02T12:00:00.000Z'
  const attachment = { title: 'PR', createdAt: at }
  const linked = pullRequest({ ...attachment, url: 'https://github.com/example/repo/pull/12' })
  const issues = [
    { ...demo.issues[0], pullRequests: [...linked, ...pullRequest({ ...attachment, url: 'https://github.com/example/repo/pull/13' })] },
    { ...demo.issues[1], pullRequests: linked.map(pr => ({ ...pr, url: pr.url + '?view=1' })) },
  ]
  const fetch = t.mock.method(globalThis, 'fetch', async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { query } = JSON.parse(String(init?.body))
    assert.equal(query.match(/number: 12/g)?.length, 1)
    return Response.json({ data: { pr0: { pullRequest: { createdAt: opened, isDraft: true, assignees: { nodes: [{ login: 'example', avatarUrl: 'https://avatars.githubusercontent.com/u/1' }] } } }, pr1: null } })
  })

  await resolvePullRequestDetails(issues)
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(issues[0].pullRequests[0].draft, true)
  assert.equal(issues[0].pullRequests[0].assignees?.[0].name, "example")
  assert.deepEqual(issues.flatMap(issue => issue.pullRequests.map(pr => [pr.label, pr.at])),
    [['PR opened', opened], ['PR linked', at], ['PR opened', opened]])
})
