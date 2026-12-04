import type { Snapshot } from "./types.ts"

const backlog = { name: 'Backlog', type: 'backlog', color: '#5c6370' }
const progress = { name: 'In Progress', type: 'started', color: '#61afef' }
const review = { name: 'In Review', type: 'started', color: '#e5c07b' }
const done = { name: 'Done', type: 'completed', color: '#98c379' }

export const demo: Snapshot = { viewer: 'me', demo: true, issues: ([
  ['Improve workflow draft recovery', 4, 8, 16, null, 'Workflow builder'],
  ['Validate notification preferences', 2, 6, 11, 21, 'Notifications'],
  ['Add approval history to the detail view', 10, 18, null, null, 'Workflow builder'],
  ['Audit CSV import validation', 14, null, null, null, 'Import tools'],
  ['Save table filters across sessions', 6, 11, 19, 25, 'UI/UX Improvements'],
  ['Clarify empty search results', 20, null, null, null, 'UI/UX Improvements'],
  ['Add approval reminders', -22, -18, -14, -7, 'Workflow builder'],
  ['Verify CSV column mapping', -44, -38, -25, -18, 'Import tools'],
] satisfies [string, number, number | null, number | null, number | null, string][]).map(([title, created, started, reviewed, completed, name], index) => {
  const day = (value: number) => new Date(Date.now() - (28 - value) * 86400000).toISOString()
  const identifier = `DEMO-${210 + index}`
  const priority = index % 4 + 1
  const projectColors: Record<string, string> = {
    'Workflow builder': '#61afef',
    'Notifications': '#98c379',
    'Import tools': '#c678dd',
    'UI/UX Improvements': '#e5c07b',
  }
  return {
    title, identifier, source: 'demo' as const, createdAt: day(created), startedAt: started ? day(started) : null,
    updatedAt: day(completed ?? reviewed ?? started ?? created), completedAt: completed ? day(completed) : null,
    state: completed ? done : reviewed ? review : started ? progress : backlog,
    priority, priorityLabel: ['Critical', 'High', 'Medium', 'Low'][priority - 1],
    labels: [{ id: 'improvement', name: 'Improvement', color: '#61afef' }],
    creator: index % 2 ? { id: 'other', name: 'Teammate' } : { id: 'me', name: 'Demo User' },
    assignee: index === 5 ? { id: 'other', name: 'Teammate' } : { id: 'me', name: 'My issues' },
    project: { id: name, name, color: projectColors[name] },
    history: ([[started, backlog, progress], [reviewed, progress, review], [completed, review, done]] as const)
      .flatMap(([date, fromState, toState]) => date ? [{ createdAt: day(date), fromState, toState }] : []),
    pullRequests: reviewed ? [{ at: day(reviewed - 1), label: 'PR opened', title: 'Review changes', draft: index === 0, assignees: [{ name: 'Demo User' }] }] : [],
  }
}) }
