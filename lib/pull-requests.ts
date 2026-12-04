import type { Issue, PullRequest } from './types.ts'

const githubPullRequest = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d{1,10})(?:[/?#]|$)/

export function pullRequest(link: { url: string; title: string; createdAt: string; metadata?: { createdAt?: string } }): PullRequest[] {
  if (!githubPullRequest.test(link.url)) return []
  const opened = link.metadata?.createdAt
  if (opened && Number.isFinite(Date.parse(opened))) {
    return [{ url: link.url, title: link.title, at: opened, label: 'PR opened' }]
  }
  return [{ url: link.url, title: link.title, at: link.createdAt, label: 'PR linked' }]
}

export async function resolvePullRequestDetails(issues: Issue[], creatorEmails = new Map<string, string>()) {
  const token = process.env.GITHUB_TOKEN
  if (!token) return

  const pending = new Map<string, Issue['pullRequests']>()
  for (const issue of issues) {
    for (const pr of issue.pullRequests) {
      if (!pr.url) continue
      const key = pr.url.match(githubPullRequest)?.[0].replace(/[/?#]$/, '')
      if (!key) continue
      const copies = pending.get(key) || []
      copies.push(pr)
      pending.set(key, copies)
    }
  }

  const avatarsByEmail = new Map<string, string>()
  const urls = [...pending.keys()]
  for (let offset = 0; offset < urls.length; offset += 40) {
    const batch = urls.slice(offset, offset + 40)
    const fields = batch.map((url, index) => {
      const [, owner, repo, number] = url.match(githubPullRequest)!
      return `pr${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(repo)}) {
        pullRequest(number: ${Number(number)}) {
          createdAt isDraft
          author { login avatarUrl }
          assignees(first: 10) { nodes { name login avatarUrl } }
          commits(last: 1) { nodes { commit { author { email user { avatarUrl } } } } }
        }
      }`
    })
    try {
      const response = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: `query PullRequestDetails { ${fields.join('\n')} }` }),
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) break
      const result = await response.json()
      for (const [index, url] of batch.entries()) {
        const details = result.data?.[`pr${index}`]?.pullRequest
        if (!details) continue
        const commitAuthor = details.commits?.nodes?.[0]?.commit?.author
        if (commitAuthor?.email && commitAuthor.user?.avatarUrl) {
          avatarsByEmail.set(commitAuthor.email.toLowerCase(), commitAuthor.user.avatarUrl)
        }
        for (const pr of pending.get(url)!) {
          if (typeof details.createdAt === 'string' && Number.isFinite(Date.parse(details.createdAt))) {
            pr.at = details.createdAt
            pr.label = 'PR opened'
          }
          pr.draft = details.isDraft
          if (details.author) pr.author = { name: details.author.login, avatarUrl: details.author.avatarUrl }
          pr.assignees = details.assignees?.nodes.map((user: { name?: string; login: string; avatarUrl: string }) => ({
            name: user.name || user.login,
            avatarUrl: user.avatarUrl,
          }))
        }
      }
    } catch {
      break
    }
  }
  for (const { creator } of issues) {
    const email = creator && creatorEmails.get(creator.id)
    const avatar = email && avatarsByEmail.get(email)
    if (creator && avatar) creator.avatarUrl = avatar
  }
}
