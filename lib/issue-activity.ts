import { localCache } from './local-cache.ts'
import { query, remaining, type Connection } from './linear.ts'
import type { Person } from './types.ts'

type Comment = { id: string; createdAt: string; body: string; url: string; user?: Person | null }
type Change = {
  id: string
  createdAt: string
  actor?: Person | null
  fromAssigneeId?: string | null
  toAssigneeId?: string | null
  toAssignee?: Person | null
  fromProjectId?: string | null
  toProjectId?: string | null
  toProject?: { name: string } | null
  fromPriority?: number | null
  toPriority?: number | null
  fromDueDate?: string | null
  toDueDate?: string | null
  archived?: boolean | null
}

export type IssueActivity = {
  id: string
  at: string
  label: string
  person?: Person | null
  summary?: string
  body?: string
  url?: string
}

const personFields = '{ name avatarUrl }'
const fields = {
  comments: `id createdAt url body user ${personFields}`,
  history: `id createdAt actor ${personFields}
    fromAssigneeId toAssigneeId toAssignee { name }
    fromProjectId toProjectId toProject { name }
    fromPriority toPriority fromDueDate toDueDate archived`,
}
const page = 'pageInfo { hasNextPage endCursor }'
const priorities = ['No priority', 'Urgent', 'High', 'Medium', 'Low']

export function activityFromChanges(changes: Change[], comments: Comment[]): IssueActivity[] {
  return [
    ...changes.flatMap(change => {
      const events: IssueActivity[] = []
      const add = (label: string, summary?: string) => events.push({
        id: `${change.id}:${label}`, at: change.createdAt, label, summary, person: change.actor,
      })
      if (change.fromAssigneeId || change.toAssigneeId) {
        add('Assignee changed', change.toAssignee?.name || (change.toAssigneeId ? 'Assigned' : 'Unassigned'))
      }
      if (change.fromProjectId || change.toProjectId) {
        add('Project changed', change.toProject?.name || (change.toProjectId ? 'Project assigned' : 'Project removed'))
      }
      if (change.fromPriority != null || change.toPriority != null) {
        add('Priority changed', priorities[change.toPriority ?? 0])
      }
      if (change.fromDueDate || change.toDueDate) {
        add('Due date changed', change.toDueDate || 'Due date removed')
      }
      if (change.archived != null) add(change.archived ? 'Archived' : 'Unarchived')
      return events
    }),
    ...comments.map(comment => ({
      id: comment.id,
      at: comment.createdAt,
      label: 'Comment',
      body: comment.body,
      url: comment.url,
      person: comment.user,
    })),
  ]
}

async function fetchIssueActivity(id: string) {
  const data = await query<{ issue: { team: { key: string }; comments: Connection<Comment>; history: Connection<Change> } | null }>(`
    query IssueActivity($id: String!) {
      issue(id: $id) {
        team { key }
        comments(first: 50) { ${page} nodes { ${fields.comments} } }
        history(first: 50) { ${page} nodes { ${fields.history} } }
      }
    }`, { id })
  if (data.issue?.team.key !== (process.env.LINEAR_TEAM_KEY || 'GOV')) return null

  const paginate = <T>(field: keyof typeof fields, connection: Connection<T>) =>
    remaining(connection, async after => {
      const data = await query<{ issue: Record<string, Connection<T>> }>(`
        query IssueActivityPage($id: String!, $after: String!) {
          issue(id: $id) {
            ${field}(first: 50, after: $after) { ${page} nodes { ${fields[field]} } }
          }
        }`, { id, after })
      return data.issue[field]
    })
  const [changes, comments] = await Promise.all([
    paginate('history', data.issue.history),
    paginate('comments', data.issue.comments),
  ])
  return activityFromChanges(changes, comments)
}

const cachedActivity = localCache<IssueActivity[] | null>('activity', 2 * 60_000, 48)

export function loadIssueActivity(id: string) {
  return cachedActivity(id, () => fetchIssueActivity(id))
}
