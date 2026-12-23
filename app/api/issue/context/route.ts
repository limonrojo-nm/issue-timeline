import { lstat } from 'node:fs/promises'
import { isLocalRequest, readLocalMarkdown } from '../../../../lib/local-markdown.ts'
import { isAbsolute, join } from 'node:path'

const headers = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  if (!isLocalRequest(request)) {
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
  try {
    const folder = join(directory, name)
    const stat = await lstat(folder).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (stat && !stat.isDirectory()) throw new Error('Invalid issue folder')
    for (const root of stat ? [folder, directory] : [directory]) {
      for (const filename of filenames) {
        const markdown = await readLocalMarkdown(join(root, filename))
        if (markdown !== undefined) return Response.json({ markdown }, { headers })
      }
    }
  } catch {
    return Response.json({ error: 'Could not read the context document.' }, { status: 500, headers })
  }
  return Response.json({ missing: true }, { headers })
}
