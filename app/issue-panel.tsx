import { useEffect, useState, type ReactNode } from 'react'
import type { IssueActivity } from '../lib/issue-activity.ts'
import type { Issue } from '../lib/types.ts'
import { getJson } from '../lib/http.ts'
import { IssueBadge, PriorityBadge } from './issue-badges.tsx'
import { IssueLinks } from './issue-links.tsx'
import { IssueContext } from './issue-context.tsx'
import { IssueHistory } from './issue-history.tsx'

export function IssuePanel({ issue, close, collapsed, terminal, deEmphasized, toggleEmphasis }: {
  deEmphasized: boolean; toggleEmphasis: () => void
  issue: Issue; close: () => void; collapsed: boolean; terminal: ReactNode
}) {
  const [tab, setTab] = useState<'history' | 'context'>('history')
  const [activity, setActivity] = useState<IssueActivity[] | null>(null)
  const [activityError, setActivityError] = useState('')
  useEffect(() => {
    if (collapsed) return
    const controller = new AbortController()
    getJson<{ events: IssueActivity[] }>(`/api/issue/activity?id=${encodeURIComponent(issue.identifier)}${issue.source === 'demo' ? '&demo' : ''}`, controller.signal)
      .then(({ events }) => { setActivity(events); setActivityError('') })
      .catch(error => { if (!controller.signal.aborted) setActivityError(error.message) })
    return () => controller.abort()
  }, [issue.identifier, issue.source, collapsed])
  return <aside id="issue-details" aria-label="Issue details" hidden={collapsed}>
    <div className="details-header">
    <header className="panel-header">
      {issue.url ? <a href={issue.url} target="_blank" rel="noreferrer" title="Open issue"><code>{issue.identifier} ↗</code></a> :
        <code>{issue.identifier}</code>}
      <button onClick={close} aria-label="Collapse issue details">−</button>
    </header>
    <h2>{issue.title}</h2>
    <div className="panel-badges">
      <PriorityBadge issue={issue} showLabel />
      {issue.project && <IssueBadge {...issue.project} />}
      <IssueBadge {...issue.state} />
      {issue.labels?.map(label => <IssueBadge key={label.id} {...label} />)}
    </div>
    <nav aria-label="Issue detail views">
      {issue.source !== 'demo' && <>
        <button aria-pressed={tab === 'history'} onClick={() => setTab('history')}>History</button>
        <button aria-pressed={tab === 'context'} onClick={() => setTab('context')}>Context</button>
      </>}
      <button aria-pressed={deEmphasized} onClick={toggleEmphasis}>De-emphasize</button>
      {(!issue.source || issue.source === 'demo') && <IssueLinks issue={issue} />}
    </nav>
    </div>
    <div className="details-content">
    {tab === 'history' ? <IssueHistory issue={issue} activity={activity} error={activityError} /> :
      !collapsed && <IssueContext identifier={issue.identifier} />}
    </div>
    {terminal}
  </aside>
}
