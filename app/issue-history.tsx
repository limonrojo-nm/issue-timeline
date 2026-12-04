import type { CSSProperties } from 'react'
import type { IssueActivity } from '../lib/issue-activity.ts'
import { timeline } from '../lib/timeline.ts'
import type { Issue, Person } from '../lib/types.ts'
import { Avatar } from './avatar.tsx'
import { PanelMarkdown } from './panel-markdown.tsx'

const localDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const localTime = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
})

type HistoryEvent = {
  at: string
  label: string
  kind: 'created' | 'status' | 'change' | 'comment' | 'pr'
  peopleLabel: string
  people?: Person[]
  color?: string
  title?: string
  url?: string
  draft?: boolean
  id?: string
  body?: string
  summary?: string
}

export function IssueHistory({ issue, activity, error }: { issue: Issue; activity: IssueActivity[] | null; error: string }) {
  const events: HistoryEvent[] = [
    ...timeline(issue).map((event, index): HistoryEvent => ({
      at: event.at, label: index ? event.state?.name || 'Status changed' : 'Issue created',
      kind: index ? 'status' : 'created', color: index ? event.state?.color : undefined,
      people: !index && issue.creator ? [issue.creator] : undefined, peopleLabel: 'Created by',
    })),
    ...(activity || []).map((event): HistoryEvent => ({
      ...event, kind: event.body === undefined ? 'change' : 'comment',
      people: event.person ? [event.person] : undefined,
      peopleLabel: event.body === undefined ? 'Changed by' : 'Comment by',
    })),
    ...issue.pullRequests.map((pr): HistoryEvent => ({
      ...pr, kind: 'pr', people: pr.assignees?.length ? pr.assignees : pr.author ? [pr.author] : undefined,
      peopleLabel: pr.assignees?.length ? 'PR assignee' : 'PR author',
    })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))

  return <>
    {(!activity || error) && <p className="activity-status" role="status">{error || 'Loading issue activity…'}</p>}
    <ol className="events" role="list" aria-label="Issue history">{events.map((event, index) => {
      const date = new Date(event.at)
      const day = localDate.format(date)
      const startsDay = index === 0 || day !== localDate.format(new Date(events[index - 1].at))
      return <li key={event.id || `${event.at}:${index}`}>
        {startsDay && <h3 className="event-date">{day}</h3>}
        <div className="history-entry" data-kind={event.kind}
          style={{ '--event-color': event.color } as CSSProperties}>
          <div className="event-summary">
            <strong>{event.label}</strong>
            {event.draft && <span className="draft-label">Draft</span>}
            {event.people?.length ? <span className="event-people">
              {event.people.map(person => <Avatar key={person.name} person={person} label={event.peopleLabel} />)}
              {event.kind !== 'pr' && event.people[0].name}
            </span> : null}
          </div>
          {event.summary && <div className="event-value">{event.summary}</div>}
          {event.body !== undefined && <details className="history-comment">
            <summary><span>{event.body.trim().replace(/\*\*|`/g, '').replace(/\s+/g, ' ') || 'Read comment'}</span></summary>
            <div className="rendered-markdown"><PanelMarkdown>{event.body}</PanelMarkdown></div>
            {event.url && <a className="event-link" href={event.url} target="_blank" rel="noreferrer">Open in tracker ↗</a>}
          </details>}
          {event.url && event.body === undefined && <a className="event-link" href={event.url}
            target="_blank" rel="noreferrer">{event.title || 'Open pull request'} ↗</a>}
          <time dateTime={event.at}>{localTime.format(date)}</time>
        </div>
      </li>
    })}</ol>
  </>
}
