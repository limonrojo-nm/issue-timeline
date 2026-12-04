import { demo } from '../../../lib/demo.ts'
import { activityDates, day, edgeDays, maxVisibleDays } from '../../../lib/timeline-window.ts'
import { githubIssues } from '../../../lib/github.ts'
import { jiraIssues } from '../../../lib/jira.ts'
import { localCache } from '../../../lib/local-cache.ts'
import { issueSource } from '../../../lib/source.ts'
import type { Snapshot } from '../../../lib/types.ts'
import { loadIssues } from '../../../lib/linear.ts'

const cachedRange = localCache<Snapshot>('external-ranges', 5 * 60_000, 24, false)

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!/^127\.0\.0\.1:\d+$/.test(request.headers.get('host') || '')) {
    return new Response(null, { status: 403 })
  }
  const params = new URL(request.url).searchParams
  const from = Number(params.get('from'))
  const to = Number(params.get('to'))
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to ||
      from < Date.UTC(1970, 0) || to > Date.UTC(2100, 0) || to - from > (maxVisibleDays + 2 * edgeDays) * day) {
    return Response.json({ error: 'Invalid timeline range' }, { status: 400 })
  }
  if (params.has('demo')) {
    return Response.json({ ...demo, issues: demo.issues.filter(issue => activityDates.some(field => {
      const timestamp = Date.parse(issue[field] || '')
      return timestamp >= from && timestamp <= to
    })) })
  }
  const owner = params.get('owner') || 'all'
  if (!/^(me|all|unassigned|[a-z0-9:_-]{1,128})$/i.test(owner)) {
    return Response.json({ error: 'Invalid owner filter' }, { status: 400 })
  }
  try {
    const source = issueSource()
    const start = new Date(from).toISOString()
    const end = new Date(to).toISOString()
    const refresh = params.has('refresh')
    if (source === 'linear' && !process.env.LINEAR_API_KEY?.trim()) {
      return Response.json({ error: 'Set LINEAR_API_KEY to connect Linear, or open the demo.' }, { status: 503 })
    }
    const snapshot = source === 'linear' ? await loadIssues(start, end, owner, refresh) :
      await cachedRange(`${source}/${start}/${end}/${owner}`,
        () => (source === 'github' ? githubIssues : jiraIssues)(start, end, owner), refresh)
    return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Unable to load issues' }, { status: 502 })
  }
}
