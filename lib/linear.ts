import { activityDates } from './timeline-window.ts'
import { localCache } from './local-cache.ts'
import { pullRequest, resolvePullRequestDetails } from './pull-requests.ts'
import type { Issue, Named, Snapshot, Transition } from './types.ts'

export type Connection<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string } }
type Attachment = { url: string; title: string; createdAt: string; metadata?: { createdAt?: string } }
type LinearIssue = Omit<Issue, 'creator' | 'history' | 'pullRequests' | 'labels'> & {
  creator?: (NonNullable<Issue['creator']> & { email?: string }) | null
  labels?: Connection<NonNullable<Issue['labels']>[number]>
  history: Connection<Transition>
  attachments: Connection<Attachment>
}

const state = '{ name type color }'
const issueFields = `
  identifier title url createdAt updatedAt startedAt completedAt canceledAt priority priorityLabel
  state ${state} creator { id name avatarUrl email } assignee { id name } project { id name color }
`
const historyFields = `createdAt fromState ${state} toState ${state}`
const labelFields = 'id name color'
const attachmentFields = 'url title createdAt metadata'
const pageInfo = 'pageInfo { hasNextPage endCursor }'

export async function query<T>(document: string, variables: Record<string, unknown>): Promise<T> {
  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { Authorization: process.env.LINEAR_API_KEY?.trim() ?? "", 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: document, variables }),
    signal: AbortSignal.timeout(20000),
  })
  if (response.status === 401) throw new Error('Linear rejected the API key. Restart the app with a valid read-only key.')
  if (!response.ok) throw new Error(`Linear request failed (${response.status})`)
  const result = await response.json()
  if (result.errors?.length || !result.data) throw new Error('Linear could not return the requested issue data')
  return result.data
}

export async function remaining<T>(first: Connection<T>, getPage: (after: string) => Promise<Connection<T>>) {
  const nodes = [...first.nodes]
  let page = first
  while (page.pageInfo.hasNextPage) {
    page = await getPage(page.pageInfo.endCursor)
    nodes.push(...page.nodes)
  }
  return nodes
}

async function fetchIssues(from: string, to: string, owner: string): Promise<Snapshot> {
  const key = process.env.LINEAR_TEAM_KEY?.trim()
  if (!key) throw new Error('Set LINEAR_TEAM_KEY to your Linear team key.')
  const { viewer, team } = await query<{ viewer: Named; team: { members: Connection<Named> } }>(`
    query DashboardOwner($key: String!) {
      viewer { id name }
      team(id: $key) { members(first: 100) { ${pageInfo} nodes { id name } } }
    }`, { key })
  const owners = await remaining(team.members, async after => {
    const data = await query<{ team: { members: Connection<Named> } }>(`
      query DashboardMembers($key: String!, $after: String!) {
        team(id: $key) { members(first: 100, after: $after) { ${pageInfo} nodes { id name } } }
      }`, { key, after })
    return data.team.members
  })
  const assignee = owner === 'all' ? undefined : owner === 'unassigned'
    ? { null: true } : { id: { eq: owner === 'me' ? viewer.id : owner } }
  const filter = {
    team: { key: { eq: key } },
    createdAt: { lte: to },
    or: activityDates.map(field => ({ [field]: { gte: from, lte: to } })),
    assignee,
  }
  const list = (after: string | null) => query<{ issues: Connection<LinearIssue> }>(`
    query Dashboard($after: String, $filter: IssueFilter!) {
      issues(first: 40, after: $after, includeArchived: true, filter: $filter) {
        ${pageInfo}
        nodes {
          ${issueFields}
          labels(first: 10) { ${pageInfo} nodes { ${labelFields} } }
          history(first: 30) { ${pageInfo} nodes { ${historyFields} } }
          attachments(first: 15) { ${pageInfo} nodes { ${attachmentFields} } }
        }
      }
    }`, { filter, after })
  const first = await list(null)
  const issues: Issue[] = []
  const creatorEmails = new Map<string, string>()
  let page = first.issues
  for (;;) {
    for (const { creator, history, attachments, labels, ...issue } of page.nodes) {
      const paginate = <T>(field: string, fields: string, connection: Connection<T>) => remaining(connection, async after => {
        const data = await query<{ issue: Record<string, Connection<T>> }>(`
          query Detail($id: String!, $after: String!) {
            issue(id: $id) { ${field}(first: 50, after: $after) { ${pageInfo} nodes { ${fields} } } }
          }`, { id: issue.identifier, after })
        return data.issue[field]
      })
      const [events, links, issueLabels] = await Promise.all([
        paginate('history', historyFields, history),
        paginate('attachments', attachmentFields, attachments),
        labels ? paginate('labels', labelFields, labels) : [],
      ])
      if (creator?.email) creatorEmails.set(creator.id, creator.email.toLowerCase())
      issues.push({ ...issue, creator: creator && { id: creator.id, name: creator.name, avatarUrl: creator.avatarUrl },
        labels: issueLabels, history: events, pullRequests: links.flatMap(pullRequest) })
    }
    if (!page.pageInfo.hasNextPage) break
    page = (await list(page.pageInfo.endCursor)).issues
  }
  await resolvePullRequestDetails(issues, creatorEmails)
  return { issues, viewer: viewer.id, owners }
}

const cachedRange = localCache<Snapshot>('activity-ranges', 5 * 60_000, 24)

export function loadIssues(from: string, to: string, owner = 'me', refresh = false) {
  return cachedRange(`${from}/${to}/${owner}`, () => fetchIssues(from, to, owner), refresh)
}
