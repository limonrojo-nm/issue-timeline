export function issueSource() {
  const source = process.env.TIMELINE_SOURCE?.trim().toLowerCase() || 'linear'
  if (source !== 'linear' && source !== 'github' && source !== 'jira') {
    throw new Error('Set TIMELINE_SOURCE to linear, github, or jira.')
  }
  return source
}
