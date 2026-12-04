import type { CSSProperties } from 'react'
import type { Issue } from '../lib/types.ts'

export function PriorityBadge({ issue, showLabel = false }: { issue: Issue; showLabel?: boolean }) {
  const priority = issue.priority === 1 ? 'Critical' : issue.priorityLabel
  const filledBars = 5 - issue.priority
  return <span className="priority-badge" data-priority={issue.priority} title={priority}>
    <span className="priority-icon" aria-hidden="true">
      {issue.priority === 1 ? '!' : issue.priority >= 2 && issue.priority <= 4
        ? <span className="priority-bars">{[1, 2, 3].map(bar =>
          <i key={bar} data-filled={bar <= filledBars} />)}</span>
        : '···'}
    </span>
    {showLabel ? priority : <span className="visually-hidden">{priority}</span>}
  </span>
}

export function IssueBadge({ name, color }: { name: string; color?: string | null }) {
  return <span className="issue-badge" title={name}
    style={{ '--badge-color': color } as CSSProperties}>{name}</span>
}
