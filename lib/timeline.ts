import type { Issue } from "./types.ts"

export function timeline(issue: Issue) {
  const transitions = issue.history.filter(event => event.toState)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  const initial = transitions.length ? transitions[0].fromState : issue.state
  let started = initial?.type === 'started'
  return [
    { at: issue.createdAt, state: initial },
    ...transitions.map(event => ({ at: event.createdAt, state: event.toState })),
  ].map(segment => {
    started ||= segment.state?.type === 'started'
    return { ...segment, started }
  })
}
