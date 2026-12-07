import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

const headers = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  const host = request.headers.get('host') || ''
  const site = request.headers.get('sec-fetch-site')
  if (!/^127\.0\.0\.1:\d+$/.test(host) || (site && site !== 'same-origin')) {
    return new Response(null, { status: 403, headers })
  }

  const params = new URL(request.url).searchParams
  const id = params.get('id') || ''
  const lang = params.get('lang')
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(id) || (lang !== 'en' && lang !== 'es')) {
    return Response.json({ error: 'Invalid issue or language' }, { status: 400, headers })
  }

  const directory = process.env.TIMELINE_CONTEXT_DIR
  if (!directory) return Response.json({ configured: false }, { headers })
  if (!isAbsolute(directory)) {
    return Response.json({ error: 'The context folder must be an absolute path.' }, { status: 500, headers })
  }

  const name = id.toLowerCase()
  const filenames = [`${name}.${lang}.md`]
  if (lang === 'en') filenames.push(`${name}.md`)
  for (const filename of filenames) {
    try {
      const file = await open(join(directory, filename), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      try {
        if (!(await file.stat()).isFile()) throw new Error('Expected a regular file')
        return Response.json({ markdown: await file.readFile('utf8') }, { headers })
      } finally {
        await file.close()
      }
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') continue
      return Response.json({ error: 'Could not read the context document.' }, { status: 500, headers })
    }
  }
  return Response.json({ missing: true }, { headers })
}
