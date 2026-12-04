import type { IssueActivity } from './issue-activity.ts'
import type { Issue, State } from './types.ts'

type User = { login: string; avatar_url: string }
type GitHubIssue = {
  number: number; title: string; html_url: string; created_at: string; updated_at: string
  closed_at: string | null; state: string; user: User | null; assignee: User | null
  assignees: User[]; labels: { id: number; name: string; color: string }[]; pull_request?: object
}
type Event = { event: string; created_at: string }
type Comment = { id: number; created_at: string; body: string; html_url: string; user: User | null }

const open: State = { name: 'Open', type: 'unstarted', color: '#61afef' }
const closed: State = { name: 'Closed', type: 'completed', color: '#98c379' }
const person = (user: User) => ({ id: user.login, name: user.login, avatarUrl: user.avatar_url })

function repository() {
  const name = process.env.GITHUB_REPOSITORY || ''
  if (!/^[\w-]+\/[\w.-]+$/.test(name) || /\/\.{1,2}$/.test(name)) {
    throw new Error('Set GITHUB_REPOSITORY to owner/repository.')
  }
  return name
}

async function request(path: string) {
  const token = process.env.GITHUB_TOKEN?.trim()
  const response = await fetch('https://api.github.com' + path, {
    headers: { Accept: 'application/vnd.github+json', ...(token && { Authorization: 'Bearer ' + token }) },
    signal: AbortSignal.timeout(20000), redirect: 'error',
  })
  if (!response.ok) throw new Error(`GitHub request failed (${response.status})`)
  return response
}

async function* pages<T>(path: string) {
  for (let page = 1; ; page++) {
    const response = await request(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`)
    yield* await response.json() as T[]
    if (!response.headers.get('link')?.includes('rel="next"')) return
  }
}

export async function githubIssues(from: string, to: string, owner: string) {
  const repo = repository()
  const viewer: User | null = process.env.GITHUB_TOKEN?.trim() ? await (await request('/user')).json() : null
  const owners = new Map<string, ReturnType<typeof person>>()
  const issues: Issue[] = []
  for await (const issue of pages<GitHubIssue>(`/repos/${repo}/issues?state=all&since=${encodeURIComponent(new Date(Date.parse(from) - 1000).toISOString())}`)) {
    if (issue.pull_request || ![issue.created_at, issue.updated_at, issue.closed_at].some(date => date && Date.parse(date) >= Date.parse(from) && Date.parse(date) <= Date.parse(to))) continue
    const assignees = issue.assignees.map(person)
    for (const assignee of assignees) owners.set(assignee.id, assignee)
    const target = owner === 'me' ? viewer?.login : owner
    if (owner === 'unassigned' ? assignees.length : owner !== 'all' && !assignees.some(user => user.id === target)) continue
    const history: Issue['history'] = []
    for await (const event of pages<Event>(`/repos/${repo}/issues/${issue.number}/events`)) {
      if (event.event === 'closed') history.push({ createdAt: event.created_at, fromState: open, toState: closed })
      if (event.event === 'reopened') history.push({ createdAt: event.created_at, fromState: closed, toState: open })
    }
    issues.push({
      source: 'github', identifier: `GH-${issue.number}`, title: issue.title, url: issue.html_url,
      createdAt: issue.created_at, updatedAt: issue.updated_at, completedAt: issue.closed_at,
      priority: 0, priorityLabel: 'No priority', state: issue.state === 'closed' ? closed : open,
      project: { id: repo, name: repo }, creator: issue.user && person(issue.user),
      assignee: issue.assignee && person(issue.assignee), assignees,
      labels: issue.labels.map(label => ({ id: String(label.id), name: label.name, color: '#' + label.color })),
      history, pullRequests: [],
    })
  }
  return { issues, owners: [...owners.values()], viewer: viewer?.login ?? '' }
}

export async function githubActivity(id: string) {
  if (!/^GH-\d+$/.test(id)) return null
  const events: IssueActivity[] = []
  for await (const comment of pages<Comment>(`/repos/${repository()}/issues/${id.slice(3)}/comments`)) {
    events.push({ id: String(comment.id), at: comment.created_at, label: 'Comment', body: comment.body,
      person: comment.user && person(comment.user), url: comment.html_url })
  }
  return events
}
