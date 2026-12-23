import type { Issue } from './types.ts'

export function searchIssues(issues: Issue[], search: string, matchesFilters: (issue: Issue) => boolean) {
  const term = search.trim().toLowerCase()
  const outside = new Set<Issue>()
  const matches = issues.filter(issue => {
    if (term && !`${issue.identifier} ${issue.title}`.toLowerCase().includes(term)) return false
    if (matchesFilters(issue)) return true
    if (!term) return false
    outside.add(issue)
    return true
  })
  return { matches, outside }
}
