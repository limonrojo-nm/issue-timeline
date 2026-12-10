import type { Issue } from './types.ts'

export const issueSortOptions = [
  ['updated', 'Last updated'],
  ['newest', 'Newest created'],
  ['oldest', 'Oldest created'],
  ['priority', 'Priority'],
  ['status', 'Status'],
  ['title', 'Title'],
  ['number-asc', 'Ticket number ↑'],
  ['number-desc', 'Ticket number ↓'],
] as const

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

export function orderIssues(issues: Issue[], sort: string | undefined) {
  const recent = (a: Issue, b: Issue) =>
    Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt)
  const compare: (a: Issue, b: Issue) => number = {
    newest: (a: Issue, b: Issue) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    oldest: (a: Issue, b: Issue) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
    priority: (a: Issue, b: Issue) => (a.priority || Infinity) - (b.priority || Infinity),
    status: (a: Issue, b: Issue) => collator.compare(a.state.name, b.state.name),
    title: (a: Issue, b: Issue) => collator.compare(a.title, b.title),
    'number-asc': (a: Issue, b: Issue) => collator.compare(a.identifier, b.identifier),
    'number-desc': (a: Issue, b: Issue) => collator.compare(b.identifier, a.identifier),
    updated: recent,
  }[issueSortOptions.find(([key]) => key === sort)?.[0] || 'updated']
  return issues.toSorted((a, b) => compare(a, b) || recent(a, b) || collator.compare(a.identifier, b.identifier))
}

export function issuePreferenceKey(issue: Issue) {
  return issue.url || `${issue.source || 'linear'}:${issue.identifier}`
}

export function orderByEmphasis(
  issues: Issue[], deEmphasized: ReadonlySet<string>, today: ReadonlySet<string> = new Set(),
) {
  const rank = (issue: Issue) =>
    2 * Number(deEmphasized.has(issuePreferenceKey(issue))) - Number(today.has(issue.identifier))
  return today.size || deEmphasized.size ? issues.toSorted((a, b) => rank(a) - rank(b)) : issues
}
