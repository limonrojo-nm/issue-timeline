export type State = { name: string; type: string; color: string }
export type Named = { id: string; name: string }
export type Person = { name: string; avatarUrl?: string | null }
export type Transition = { createdAt: string; fromState?: State | null; toState?: State | null }
export type PullRequest = { at: string; label: string; title: string; url?: string; draft?: boolean; assignees?: Person[]; author?: Person }

export type IssueLink = { identifier: string; title: string; url: string; state: Pick<State, 'name' | 'color'>; kind: string }

export type Issue = {
  identifier: string
  source?: 'demo' | 'github' | 'jira'
  title: string
  url?: string
  createdAt: string
  updatedAt?: string
  startedAt?: string | null
  completedAt?: string | null
  canceledAt?: string | null
  priority: number
  priorityLabel: string
  state: State
  creator?: (Named & Person) | null
  assignee?: Named | null
  assignees?: Named[]
  project?: (Named & { color?: string | null }) | null
  labels?: (Named & { color: string })[]
  history: Transition[]
  pullRequests: PullRequest[]
}

export type Snapshot = { viewer: string; demo?: boolean; owners?: Named[]; issues: Issue[] }
