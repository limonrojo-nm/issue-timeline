import { useEffect, useState } from 'react'
import { IssueBadge } from './issue-badges.tsx'
import { getJson } from '../lib/http.ts'
import type { Issue, IssueLink } from '../lib/types.ts'

export function IssueLinks({ issue }: { issue: Issue }) {
  const [requested, setRequested] = useState(false)
  const [links, setLinks] = useState<IssueLink[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!requested) return
    const controller = new AbortController()
    getJson<{ links: IssueLink[] }>(`/api/issue/links?id=${encodeURIComponent(issue.identifier)}${issue.source === 'demo' ? '&demo' : ''}`, controller.signal)
      .then(({ links }) => setLinks(links))
      .catch(error => { if (!controller.signal.aborted) setError(error.message) })
    return () => controller.abort()
  }, [issue.identifier, issue.source, requested])

  const prs = [...new Map(issue.pullRequests.filter(pr => pr.url).map(pr => [pr.url, pr])).values()]
  return <>
    <details name="issue-links" className="issue-link-menu">
      <summary title="Pull requests">PRs {prs.length > 0 && `(${prs.length})`}</summary>
      <div className="issue-links">
        {prs.length ? <ul>{prs.map(pr => <li key={pr.url}><a href={pr.url} target="_blank" rel="noreferrer">{pr.title} ↗</a></li>)}</ul>
          : <p className="muted">No linked pull requests.</p>}
      </div>
    </details>
    <details name="issue-links" className="issue-link-menu"
      onToggle={event => { if (event.currentTarget.open) setRequested(true) }}>
      <summary title="Related tickets">Related {links?.length ? `(${links.length})` : null}</summary>
      <div className="issue-links">
        {!links && <p role="status">{error || 'Loading related issues…'}</p>}
        {links && (links.length ? <ul>{links.map(link => <li key={`${link.kind}:${link.identifier}`}>
          <IssueBadge {...link.state} />
          <a href={link.url} target="_blank" rel="noreferrer">{link.identifier} · {link.title} ↗</a>
          <small className="muted">{link.kind}</small>
        </li>)}</ul> : <p className="muted">No linked tickets.</p>)}
      </div>
    </details>
  </>
}
