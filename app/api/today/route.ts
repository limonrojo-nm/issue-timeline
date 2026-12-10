import { isAbsolute, join } from 'node:path'
import { isLocalRequest, readLocalMarkdown } from '../../../lib/local-markdown.ts'
import { focusIdentifiers, todayFilename } from '../../../lib/today.ts'

import { refreshNotionToday } from '../../../lib/today-notion.ts'

const headers = { 'Cache-Control': 'no-store' }

export function GET(request: Request) {
  return recap(request, false)
}

export function POST(request: Request) {
  if (request.headers.get('origin') !== `http://${request.headers.get('host')}`) {
    return new Response(null, { status: 403, headers })
  }
  return recap(request, true)
}

async function recap(request: Request, refresh: boolean) {
  if (!isLocalRequest(request)) return new Response(null, { status: 403, headers })

  const workspace = process.env.TIMELINE_WORKSPACE
  if (!workspace || !isAbsolute(workspace)) return Response.json({ configured: false }, { headers })

  try {
    const filename = todayFilename()
    const path = join(workspace, '.issue-timeline', filename)
    let markdown = await readLocalMarkdown(path)
    if (markdown === undefined) return Response.json({ missing: true }, { headers })
    const govus = process.env.LINEAR_TEAM_KEY?.toUpperCase() === 'GOV' &&
      (!process.env.TIMELINE_SOURCE || process.env.TIMELINE_SOURCE === 'linear')
    let error: string | undefined
    if (refresh && govus) {
      try {
        markdown = await refreshNotionToday(path, markdown, filename.slice(6, -3))
      } catch {
        error = 'Could not refresh from Notion. Showing the saved local copy.'
      }
    }
    return Response.json({ markdown, identifiers: govus ? focusIdentifiers(markdown) : [], error }, { headers })
  } catch {
    return Response.json({ error: 'Could not read the local Today recap.' }, { status: 500, headers })
  }
}
