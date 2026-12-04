import type { IssueActivity } from './issue-activity.ts'
import type { Issue, State } from './types.ts'

type User = { accountId: string; displayName: string; avatarUrls?: Record<string, string> }
type Status = { name: string; statusCategory: { key: string } }
type JiraIssue = { key: string; fields: {
  summary: string; created: string; updated: string; resolutiondate: string | null; status: Status
  creator: User | null; assignee: User | null; project: { id: string; name: string }; labels: string[]
} }
type Change = { id: string; created: string; author?: User; items: { field: string; fromString: string; toString: string }[] }
type Adf = { type: string; text?: string; content?: Adf[] }
type Comment = { id: string; created: string; author?: User; body: Adf }

const person = (user: User) => ({ id: user.accountId, name: user.displayName, avatarUrl: user.avatarUrls?.['48x48'] })
const colors: Record<string, string> = { started: '#61afef', completed: '#98c379', unstarted: '#5c6370' }

function state(name: string, category?: string): State {
  const type = category === 'done' ? 'completed' : category === 'indeterminate' ? 'started' : 'unstarted'
  return { name, type, color: colors[type] }
}

function site() {
  const origin = (process.env.JIRA_BASE_URL || '').trim().replace(/\/$/, '')
  if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/i.test(origin)) {
    throw new Error('Set JIRA_BASE_URL to https://your-site.atlassian.net.')
  }
  return origin
}

async function get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const email = process.env.JIRA_EMAIL?.trim()
  const token = process.env.JIRA_API_TOKEN?.trim()
  if (!email || !token) throw new Error('Set JIRA_EMAIL and JIRA_API_TOKEN to connect Jira Cloud.')
  const response = await fetch(`${site()}/rest/api/3/${path}?${new URLSearchParams(params)}`, {
    headers: { Accept: 'application/json', Authorization: 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64') },
    signal: AbortSignal.timeout(20000), redirect: 'error',
  })
  if (!response.ok) throw new Error(`Jira request failed (${response.status})`)
  return response.json()
}

function projectKey() {
  const project = (process.env.JIRA_PROJECT_KEY || '').trim().toUpperCase()
  if (!/^[A-Z][A-Z0-9_]+$/.test(project)) throw new Error('Set JIRA_PROJECT_KEY to your Jira project key.')
  return project
}

export async function jiraIssues(from: string, to: string, owner: string) {
  const project = projectKey()
  const viewer = await get<User>('myself')
  const statuses = (await get<{ statuses: Status[] }[]>(`project/${project}/statuses`)).flatMap(type => type.statuses)
  const stateFor = (name: string) => state(name, statuses.find(status => status.name === name)?.statusCategory.key)
  const owners = new Map<string, ReturnType<typeof person>>()
  const issues: Issue[] = []
  // JQL interprets dates in the account timezone. Widen the query and filter exact timestamps locally.
  const day = new Date(Date.parse(from) - 86400000).toISOString().slice(0, 10)
  let nextPageToken = ''
  do {
    const result = await get<{ issues: JiraIssue[]; nextPageToken?: string }>('search/jql', {
      jql: `project = "${project}" AND updated >= "${day}" ORDER BY updated DESC`,
      fields: 'summary,created,updated,resolutiondate,status,creator,assignee,project,labels',
      maxResults: '100', ...(nextPageToken && { nextPageToken }),
    })
    for (const { key, fields } of result.issues) {
      if (![fields.created, fields.updated, fields.resolutiondate].some(date => date &&
        Date.parse(date) >= Date.parse(from) && Date.parse(date) <= Date.parse(to))) continue
      const assignee = fields.assignee && person(fields.assignee)
      if (assignee) owners.set(assignee.id, assignee)
      const target = owner === 'me' ? viewer.accountId : owner
      if (owner === 'unassigned' ? assignee : owner !== 'all' && assignee?.id !== target) continue
      const history: Issue['history'] = []
      for await (const change of jiraPages<Change>(`issue/${encodeURIComponent(key)}/changelog`, 'values')) {
        for (const item of change.items) {
          if (item.field === 'status' && item.fromString && item.toString) {
            history.push({ createdAt: change.created, fromState: stateFor(item.fromString), toState: stateFor(item.toString) })
          }
        }
      }
      issues.push({
        source: 'jira', identifier: key, title: fields.summary, url: `${site()}/browse/${encodeURIComponent(key)}`,
        createdAt: fields.created, updatedAt: fields.updated, completedAt: fields.resolutiondate,
        startedAt: history.find(change => change.toState?.type === 'started')?.createdAt,
        creator: fields.creator && person(fields.creator), assignee, project: fields.project,
        state: state(fields.status.name, fields.status.statusCategory.key),
        labels: fields.labels.map(name => ({ id: name, name, color: '#61afef' })),
        priority: 0, priorityLabel: 'No priority', history, pullRequests: [],
      })
    }
    nextPageToken = result.nextPageToken || ''
  } while (nextPageToken)
  return { issues, owners: [...owners.values()], viewer: viewer.accountId }
}

async function* jiraPages<T>(path: string, field: string) {
  let offset = 0
  for (;;) {
    const page = await get<Record<string, T[]> & { total: number; isLast?: boolean }>(path, {
      startAt: String(offset), maxResults: '100',
    })
    const items = page[field]
    yield* items
    offset += items.length
    if (!items.length || page.isLast || offset >= page.total) return
  }
}

function plainText(node: Adf): string {
  return node.text ?? (node.content ?? []).map(plainText).join(node.type === 'doc' ? '\n\n' : '')
}

export async function jiraActivity(id: string) {
  if (id.slice(0, id.lastIndexOf('-')) !== projectKey()) return null
  const events: IssueActivity[] = []
  for await (const comment of jiraPages<Comment>(`issue/${encodeURIComponent(id)}/comment`, 'comments')) {
    events.push({ id: comment.id, at: comment.created, label: 'Comment', body: plainText(comment.body),
      person: comment.author && person(comment.author) })
  }
  return events
}
