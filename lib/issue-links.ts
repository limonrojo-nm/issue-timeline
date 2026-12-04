import { query, remaining, type Connection } from './linear.ts'
import type { IssueLink } from './types.ts'

type Ticket = Omit<IssueLink, 'kind'>
type Relation = { type: string; ticket: Ticket | null }
const ticketFields = 'identifier title url state { name color }'
const pageInfo = 'pageInfo { hasNextPage endCursor }'

export async function loadIssueLinks(id: string): Promise<IssueLink[]> {
  const connections = {
    relations: `type ticket: relatedIssue { ${ticketFields} }`,
    inverseRelations: `type ticket: issue { ${ticketFields} }`,
    children: ticketFields,
  }
  const first = await query<{ issue: {
    parent: Ticket | null
    relations: Connection<Relation>
    inverseRelations: Connection<Relation>
    children: Connection<Ticket>
  } }>(`
    query IssueLinks($id: String!) {
      issue(id: $id) {
        parent { ${ticketFields} }
        ${Object.entries(connections).map(([field, fields]) =>
          `${field}(first: 25, includeArchived: true) { ${pageInfo} nodes { ${fields} } }`).join('\n')}
      }
    }`, { id })
  const { issue } = first
  const paginate = <T>(field: keyof typeof connections, connection: Connection<T>) =>
    remaining(connection, async after => {
      const result = await query<{ issue: { page: Connection<T> } }>(`
        query IssueLinksPage($id: String!, $after: String!) {
          issue(id: $id) {
            page: ${field}(first: 25, after: $after, includeArchived: true) {
              ${pageInfo} nodes { ${connections[field]} }
            }
          }
        }`, { id, after })
      return result.issue.page
    })
  const [outgoing, incoming, children] = await Promise.all([
    paginate('relations', issue.relations),
    paginate('inverseRelations', issue.inverseRelations),
    paginate('children', issue.children),
  ])
  const relations = (nodes: Relation[], inverse: boolean) => nodes.flatMap(({ type, ticket }) => {
    if (!ticket) return []
    const kind = type === 'blocks' ? (inverse ? 'Blocked by' : 'Blocks')
      : type === 'duplicate' ? (inverse ? 'Duplicate' : 'Duplicate of') : 'Related'
    return [{ ...ticket, kind }]
  })
  const links = [
    ...relations(outgoing, false),
    ...relations(incoming, true),
    ...(issue.parent ? [{ ...issue.parent, kind: 'Parent' }] : []),
    ...children.map(ticket => ({ ...ticket, kind: 'Sub-issue' })),
  ]
  return [...new Map(links.map(link => [`${link.kind}:${link.identifier}`, link])).values()]
}
