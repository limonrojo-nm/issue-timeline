import { constants } from 'node:fs'
import { open } from 'node:fs/promises'

export function isLocalRequest(request: Request) {
  const host = request.headers.get('host') || ''
  const site = request.headers.get('sec-fetch-site')
  return /^127\.0\.0\.1:\d+$/.test(host) && (!site || site === 'same-origin')
}

export async function readLocalMarkdown(path: string) {
  try {
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const stat = await file.stat()
      if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error('Invalid Markdown file')
      return await file.readFile('utf8')
    } finally {
      await file.close()
    }
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined
    throw error
  }
}
