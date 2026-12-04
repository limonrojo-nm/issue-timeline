import { loadIssueLinks } from '../../../../lib/issue-links.ts'

import { issueSource } from '../../../../lib/source.ts'

export async function GET(request: Request) {
  if (!/^127\.0\.0\.1:\d+$/.test(request.headers.get('host') || '')) {
    return new Response(null, { status: 403 })
  }
  const params = new URL(request.url).searchParams
  const id = params.get('id') || ''
  if (!/^[A-Z][A-Z0-9]*-\d+$/.test(id)) return Response.json({ error: 'Invalid issue' }, { status: 400 })
  if (params.has('demo')) return Response.json({ links: [] })
  try {
    if (issueSource() !== 'linear') return Response.json({ links: [] })
    if (!process.env.LINEAR_API_KEY) return Response.json({ error: 'Linear is disconnected' }, { status: 503 })
    return Response.json({ links: await loadIssueLinks(id) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'Could not load Linear links' }, { status: 502 })
  }
}
