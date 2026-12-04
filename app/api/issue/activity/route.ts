import { loadIssueActivity } from '../../../../lib/issue-activity.ts'

import { githubActivity } from '../../../../lib/github.ts'
import { jiraActivity } from '../../../../lib/jira.ts'
import { issueSource } from '../../../../lib/source.ts'

export async function GET(request: Request) {
  if (!/^127\.0\.0\.1:\d+$/.test(request.headers.get('host') || '')) {
    return new Response(null, { status: 403 })
  }
  const params = new URL(request.url).searchParams
  const id = params.get('id') || ''
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(id)) return Response.json({ error: 'Invalid issue' }, { status: 400 })
  if (params.has('demo')) return Response.json({ events: [{
    id: 'demo-comment',
    at: new Date(Date.now() - 86400000).toISOString(),
    label: 'Comment',
    person: { name: 'Demo User' },
    body: 'The acceptance criteria are ready for review.',
  }] })
  try {
    const source = issueSource()
    if (source === 'linear' && !process.env.LINEAR_API_KEY) {
      return Response.json({ error: 'Linear is disconnected' }, { status: 503 })
    }
    const events = await (source === 'github' ? githubActivity : source === 'jira' ? jiraActivity : loadIssueActivity)(id)
    if (!events) return Response.json({ error: 'Issue unavailable' }, { status: 404 })
    return Response.json({ events }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'Could not load issue activity' }, { status: 502 })
  }
}
