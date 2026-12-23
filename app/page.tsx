'use client'

import { searchIssues } from '../lib/issue-search.ts'
import { version } from '../package.json'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { moveProject, orderProjects } from '../lib/project-order.ts'
import { issuePreferenceKey, issueSortOptions, orderByEmphasis, orderIssues } from '../lib/issue-order.ts'
import type { Issue, Snapshot } from '../lib/types.ts'
import { IssueBadge, PriorityBadge } from './issue-badges.tsx'
import { TerminalDock } from './terminal-dock.tsx'
import { TodayPanel } from './today-panel.tsx'
import type { TodayRecap } from './today-panel.tsx'
import { IssuePanel } from './issue-panel.tsx'
import { Avatar } from './avatar.tsx'
import { getJson } from '../lib/http.ts'
import { day, edgeDays, maxVisibleDays } from '../lib/timeline-window.ts'
import { timeline } from '../lib/timeline.ts'

const outsideKey = 'outside-filters:'
const storageKey = 'linear-timeline-filters'
const todayGroupKey = 'govus-today:'
const emphasisKey = 'issue-timeline-de-emphasized'
const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: '2-digit' })
export default function Dashboard() {
  const [data, setData] = useState<Snapshot | null>(null)
  const [filters, setFilters] = useState<Record<string, string> | null>(null)
  const [deEmphasized, setDeEmphasized] = useState(new Set<string>())
  const [collapsedProjects, setCollapsedProjects] = useState<string[]>([])
  const [projectOrder, setProjectOrder] = useState<string[]>([])
  const [dropTarget, setDropTarget] = useState<{ key: string; after: boolean }>()
  const draggedProject = useRef<string | null>(null)
  const [selected, setSelected] = useState<Issue>()
  const [workspaceTerminalOpen, setWorkspaceTerminalOpen] = useState(false)
  const [workspaceTerminalHeight, setWorkspaceTerminalHeight] = useState<number>()
  const [issueTerminalOpen, setIssueTerminalOpen] = useState(false)
  const [issueTerminalHeight, setIssueTerminalHeight] = useState<number>()
  const [issueTerminalSessions, setIssueTerminalSessions] = useState(new Set<string>())
  const [collapsed, setCollapsed] = useState(false)
  const [columnWidth, setColumnWidth] = useState<number>()
  const columnDrag = useRef<{ x: number; width: number } | null>(null)
  const [paneWidth, setPaneWidth] = useState(320)
  const paneDrag = useRef<{ id: number; x: number; width: number } | null>(null)

  const [todayOpen, setTodayOpen] = useState(false)
  const [todayRecap, setTodayRecap] = useState<TodayRecap>()
  const [todayRevision, setTodayRevision] = useState(0)
  const [todayLoading, setTodayLoading] = useState(true)
  const todayIds = useMemo(() => new Set(todayRecap?.identifiers), [todayRecap])

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('demo')) return
    const controller = new AbortController()
    setTodayLoading(true)
    const request = todayRevision
      ? fetch('/api/today', { method: 'POST', signal: controller.signal }).then(response => response.json() as Promise<TodayRecap>)
      : getJson<TodayRecap>('/api/today', controller.signal)
    request
      .then(recap => { if (!controller.signal.aborted) setTodayRecap(recap) })
      .catch(error => {
        if (!controller.signal.aborted) setTodayRecap({ error: error.message })
      })
      .finally(() => { if (!controller.signal.aborted) setTodayLoading(false) })
    return () => controller.abort()
  }, [todayRevision])

  function resizePane(width: number) {
    setPaneWidth(Math.round(Math.max(285, Math.min(width, window.innerWidth * .55))))
  }

  function openIssue(issue: Issue) {
    setTodayOpen(false)
    setSelected(issue)
    setCollapsed(false)
  }
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [offset, setOffset] = useState(0)
  const [days, setDays] = useState(28)
  const [requestOffset, setRequestOffset] = useState(0)
  const chart = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)
  const [dragDays, setDragDays] = useState(0)
  const drag = useRef<{ id: number; x: number; delta: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const refreshRequested = useRef(false)
  const optionsSeen = useRef(new Map<string, Map<string, string>>())
  const [anchor] = useState(() => Math.floor((Date.now() - 3 * 3600000) / day) * day + 3 * 3600000 + day)
  const rangeEnd = anchor - (requestOffset - edgeDays) * day
  const rangeStart = rangeEnd - (days + 2 * edgeDays) * day

  useEffect(() => {
    const next = Math.floor(offset / edgeDays) * edgeDays
    const timer = window.setTimeout(() => setRequestOffset(next), 150)
    return () => window.clearTimeout(timer)
  }, [offset])

  useEffect(() => {
    const grid = chart.current
    if (!grid) return

    function scrollTimeline(event: WheelEvent) {
      const delta = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX
      if (!delta || (!event.shiftKey && Math.abs(event.deltaY) >= Math.abs(delta))) return
      event.preventDefault()
      const width = grid?.querySelector('.ticks')?.clientWidth || 1
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1
      setOffset(previous => Math.max(0, previous - delta * units * days / width))
    }

    grid.addEventListener('wheel', scrollTimeline, { passive: false })
    return () => grid.removeEventListener('wheel', scrollTimeline)
  }, [days])

  function panStart(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element) ||
      !event.target.closest('.track, .ticks')) return
    suppressClick.current = false
    drag.current = { id: event.pointerId, x: event.clientX, delta: 0, moved: false }
  }

  function panMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    const distance = event.clientX - current.x
    if (!current.moved && Math.abs(distance) < 5) return
    if (!current.moved) event.currentTarget.setPointerCapture(event.pointerId)
    current.moved = true
    const width = event.currentTarget.querySelector('.ticks')?.clientWidth || 1
    current.delta = Math.max(-offset, distance * days / width)
    setDragDays(current.delta)
  }

  function panEnd(event: PointerEvent<HTMLDivElement>, canceled = false) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    drag.current = null
    setDragDays(0)
    if (!current.moved) return
    suppressClick.current = true
    if (!canceled) {
      setOffset(previous => Math.max(0, previous + current.delta))
    }
  }

  useEffect(() => {
    const preview = new URLSearchParams(window.location.search).has('demo')
    let saved
    try { saved = JSON.parse(localStorage.getItem(storageKey + (preview ? '-demo' : '')) || 'null') } catch {}
    setFilters(saved && typeof saved === 'object' ? saved : {})
    try {
      const marked = JSON.parse(localStorage.getItem(emphasisKey) || '[]')
      if (Array.isArray(marked)) setDeEmphasized(new Set(marked.filter(item => typeof item === 'string')))
    } catch {}
    try {
      const groups = JSON.parse(localStorage.getItem(`${storageKey}-collapsed-projects${preview ? '-demo' : ''}`) || '[]')
      if (Array.isArray(groups)) setCollapsedProjects(groups.filter(item => typeof item === 'string'))
      const order = JSON.parse(localStorage.getItem(`${storageKey}-project-order${preview ? '-demo' : ''}`) || '[]')
      if (Array.isArray(order)) setProjectOrder(order.filter(item => typeof item === 'string'))
    } catch {}
  }, [])

  const owner = filters ? (search.trim() ? 'all' : filters.owner || 'all') : null
  useEffect(() => {
    if (!owner) return
    const controller = new AbortController()
    const preview = new URLSearchParams(window.location.search).has('demo')
    const query = new URLSearchParams({ from: String(rangeStart), to: String(rangeEnd), owner })
    if (preview) query.set('demo', '')
    if (refreshRequested.current) {
      query.set('refresh', '')
      refreshRequested.current = false
    }
    setLoading(true)
    setError('')
    getJson<Snapshot>(`/api/issues?${query}`, controller.signal).then(setData)
      .catch(error => { if (!controller.signal.aborted) setError(error.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [revision, rangeStart, rangeEnd, owner])

  const issues = data?.issues
  const dimensions: [string, string, (issue: Issue) => [string, string]][] = useMemo(() => [
    ['owner', 'Owner', issue => [issue.assignee && issue.assignee.id === data?.viewer ? 'me' : issue.assignee?.id || 'unassigned', issue.assignee?.name || 'Unassigned']],
    ['creator', 'Created by', issue => [issue.creator?.id || 'unknown', issue.creator?.name || 'Unknown']],
    ['status', 'Status', issue => [issue.state.name, issue.state.name]],
    ['project', 'Project', issue => [issue.project?.id || 'none', issue.project?.name || 'No project']],
    ['priority', 'Priority', issue => [String(issue.priority), issue.priority === 1 ? 'Critical' : issue.priorityLabel]],
  ], [data?.viewer])
  useEffect(() => {
    for (const [key, , get] of dimensions) {
      const entries = optionsSeen.current.get(key) || new Map<string, string>()
      for (const issue of issues || []) entries.set(...get(issue))
      optionsSeen.current.set(key, entries)
    }
  }, [dimensions, issues])
  const options = dimensions.map(([key, , get]) => {
    const entries = new Map([...(optionsSeen.current.get(key) || []), ...(issues || []).map(get)])
    if (key === 'owner') {
      entries.delete(data?.viewer || '')
      if (data?.viewer) entries.set('me', 'My issues')
      entries.set('unassigned', 'Unassigned')
      for (const member of data?.owners || []) {
        if (member.id !== data?.viewer) entries.set(member.id, member.name)
      }
    }
    return [...entries]
  })
  const end = anchor - (offset + dragDays) * day
  const start = end - days * day
  const position = (value: string | Date) => Math.max(0, Math.min(100, 100 * (new Date(value).getTime() - start) / (end - start)))
  const { sorted, outside } = useMemo(() => {
    const { matches, outside } = searchIssues(issues || [], search, issue =>
      dimensions.every(([key, , get]) => {
        const value = filters?.[key]
        if (!value || (key === 'owner' && value === 'all')) return true
        if (key === 'owner' && issue.assignees?.length) {
          return issue.assignees.some(assignee => assignee.id === (value === 'me' ? data?.viewer : value))
        }
        return (key === 'owner' && value === data?.viewer ? 'me' : value) === get(issue)[0]
      }))
    return { sorted: orderIssues(matches, filters?.sort), outside }
  }, [issues, dimensions, filters, data?.viewer, search])
  const visible = sorted.filter(issue =>
    Date.parse(issue.createdAt) <= end && new Date(issue.completedAt || issue.canceledAt || Date.now()).getTime() >= start)
  const groups = new Map<string, { name?: string; color?: string | null; issues: Issue[] }>()
  const excluded: Issue[] = []
  for (const issue of visible) {
    if (outside.has(issue)) {
      excluded.push(issue)
      continue
    }
    const inTodayGroup = filters?.groupByToday && todayIds.has(issue.identifier)
    const key = inTodayGroup ? todayGroupKey : filters?.groupByProject ? issue.project?.id || 'none' : 'all'
    const group = groups.get(key) || {
      name: inTodayGroup ? 'GovUS Today' : filters?.groupByProject ? issue.project?.name || 'No project' : undefined,
      color: inTodayGroup ? '#e5c07b' : filters?.groupByProject ? issue.project?.color : undefined,
      issues: [],
    }
    group.issues.push(issue)
    groups.set(key, group)
  }
  const projectKeys = orderProjects(projectOrder, [...groups.keys()].filter(key => key !== todayGroupKey))
  const groupKeys = groups.has(todayGroupKey) ? [todayGroupKey, ...projectKeys] : [...projectKeys]

  if (excluded.length) {
    groups.set(outsideKey, { name: 'Outside current filters', color: '#e5c07b', issues: excluded })
    groupKeys.push(outsideKey)
  }

  function reorderProject(source: string, target: string, after: boolean) {
    if (source === target || !projectKeys.includes(source) || !projectKeys.includes(target)) return
    const next = moveProject(projectOrder, projectKeys, source, target, after)
    setProjectOrder(next)
    localStorage.setItem(`${storageKey}-project-order${data?.demo ? '-demo' : ''}`, JSON.stringify(next))
  }

  const counts = visible.reduce((totals, issue) => {
    if (issue.state.type === 'started') totals.started++
    if (issue.state.type === 'completed') totals.completed++
    return totals
  }, { started: 0, completed: 0 })
  const sortByNumber = filters?.sort === 'number-asc' || filters?.sort === 'number-desc'
  const active = (selected && (issues?.find(issue => issue.identifier === selected.identifier) ?? selected)) ?? (data?.demo ? visible[0] : null)
  const ticks = Array.from({ length: 5 }, (_, i) => dateFormat.format(new Date(start + i * (end - start) / 4)))

  function changeFilter(key: string, value: string) {
    const next = { ...filters, [key]: value }
    setFilters(next)
    const preview = new URLSearchParams(window.location.search).has('demo')
    localStorage.setItem(storageKey + (preview ? '-demo' : ''), JSON.stringify(next))
  }

  function toggleEmphasis(issue: Issue) {
    const key = issuePreferenceKey(issue)
    const next = new Set(deEmphasized)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setDeEmphasized(next)
    localStorage.setItem(emphasisKey, JSON.stringify([...next]))
  }

  function toggleProject(key: string) {
    const next = collapsedProjects.includes(key)
      ? collapsedProjects.filter(project => project !== key)
      : [...collapsedProjects, key]
    setCollapsedProjects(next)
    localStorage.setItem(`${storageKey}-collapsed-projects${data?.demo ? '-demo' : ''}`, JSON.stringify(next))
  }

  return <div className="shell">
    <header className="masthead">
      <div className="brand"><i /><h1>Issue Timeline</h1><span>v{version}</span>{data?.demo && <span>DEMO</span>}</div>
      <div className="toolbar">
        <button onClick={() => { refreshRequested.current = true; setRevision(revision + 1) }}>Reload</button>
        {todayRecap?.configured !== false && todayRecap && <button aria-expanded={todayOpen} aria-controls="today-details"
          onClick={() => {
            if (!todayOpen) setTodayRevision(value => value + 1)
            setTodayOpen(!todayOpen)
          }}>GovUS Today</button>}
        {active && !todayOpen && <button aria-expanded={!collapsed} aria-controls="issue-details"
          onClick={() => setCollapsed(!collapsed)}>{collapsed ? 'Show details' : 'Hide details'}</button>}
      </div>
    </header>
    <div className="workspace" style={{ '--pane-width': paneWidth + 'px' } as CSSProperties}
      onPointerMove={event => {
        const drag = paneDrag.current
        if (drag?.id === event.pointerId) resizePane(drag.width + drag.x - event.clientX)
      }}
      onPointerUp={() => { paneDrag.current = null }}
      onPointerCancel={() => { paneDrag.current = null }}>
      <div className="timeline-pane">
      <main>
        <div className="timeline-header">
        <div className="filters">
          <label className="search-field">Search
            <input type="search" placeholder="Issue ID or title" value={search}
              onChange={event => setSearch(event.target.value)} />
          </label>
          {dimensions.map(([key, label], index) => <label key={key}>{label}
          <select value={filters?.[key] || ''} disabled={!data} onChange={event => changeFilter(key, event.target.value)}>
            <option value="">All</option>
            {options[index].map(([value, name]) => <option value={value} key={value}>
              {key === 'owner' && value === data?.viewer ? 'My issues' : name}
            </option>)}
            {filters?.[key] && !options[index].some(([value]) => value === filters[key]) &&
              <option value={filters[key]}>{key === 'owner' && filters[key] === data?.viewer ? 'My issues' : 'Unavailable'}</option>}
          </select>
        </label>)}
          <label>Sort by
            <select value={filters?.sort || 'updated'} onChange={event => changeFilter('sort', event.target.value)}>
              {issueSortOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
          <div className="chart-header">
            <span role="status">{loading ? "Loading range…" : ""}</span>
            <div className="period">
              <button aria-pressed={Boolean(filters?.groupByProject)} disabled={!data}
                onClick={() => changeFilter('groupByProject', filters?.groupByProject ? '' : 'yes')}>Group by project</button>
              {todayIds.size > 0 && <button aria-pressed={Boolean(filters?.groupByToday)}
                onClick={() => changeFilter('groupByToday', filters?.groupByToday ? '' : 'yes')}>Group Today</button>}
              <button onClick={() => { setOffset(0); setRequestOffset(0) }} disabled={!offset}>Today</button>
              <label className="row-height-control">Row height
                <select value={filters?.rowHeight || 'compact'}
                  onChange={event => changeFilter('rowHeight', event.target.value)}>
                  <option value="compact">Compact</option>
                  <option value="expanded">Expanded</option>
                </select>
              </label>
              <select aria-label="Time range" value={days} onChange={event => setDays(Number(event.target.value))}>
                <option value={28}>4 weeks</option><option value={90}>3 months</option><option value={maxVisibleDays}>1 year</option>
              </select>
            </div>
          </div>
          {loading && data && <div className="range-progress" aria-hidden="true" />}
        </div>
        <section className="chart" aria-label="Issue timeline" aria-busy={loading}>
          <div ref={chart} className={`chart-scroll ${dragDays ? 'panning' : ''}`}
            onPointerDown={panStart} onPointerMove={panMove}
            onPointerUp={event => panEnd(event)} onPointerCancel={event => panEnd(event, true)}
            onClickCapture={event => {
              if (suppressClick.current) {
                event.stopPropagation()
                suppressClick.current = false
              }
            }}>
            <div className="chart-grid" style={{ '--issue-width': columnWidth ? `clamp(min(115px, 55%), ${columnWidth}px, 72%)` : undefined } as CSSProperties} data-row-height={filters?.rowHeight || 'compact'}>
              <div className="row date-row"><div className="issue-column-heading"><button className="issue-column-sort"
                onClick={() => changeFilter('sort', filters?.sort === 'number-asc' ? 'number-desc' : 'number-asc')}
                title="Sort by ticket number"
                aria-label={sortByNumber
                  ? `Issue number, ${filters?.sort === 'number-asc' ? 'ascending' : 'descending'}. Reverse sort.`
                  : 'Sort by issue number'}>ISSUE {sortByNumber ? (filters?.sort === 'number-asc' ? '↑' : '↓') : '↕'}</button>
                <div className="column-divider" role="separator" aria-label="Resize issue column"
                  aria-orientation="vertical" tabIndex={0}
                  onPointerDown={event => {
                    if (!event.isPrimary || event.button !== 0) return
                    event.currentTarget.setPointerCapture(event.pointerId)
                    columnDrag.current = { x: event.clientX, width: event.currentTarget.parentElement!.clientWidth }
                  }}
                  onPointerMove={event => {
                    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !columnDrag.current) return
                    const { x, width } = columnDrag.current
                    const max = event.currentTarget.closest('.date-row')!.clientWidth * .72
                    setColumnWidth(Math.round(Math.min(max, Math.max(115, width + event.clientX - x))))
                  }}
                  onLostPointerCapture={() => { columnDrag.current = null }}
                  onKeyDown={event => {
                    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                    event.preventDefault()
                    const width = event.currentTarget.parentElement!.clientWidth
                    const max = event.currentTarget.closest('.date-row')!.clientWidth * .72
                    setColumnWidth(Math.round(Math.min(max, Math.max(115, width + (event.key === 'ArrowLeft' ? -20 : 20)))))
                  }}
                />
                </div><div className="ticks" tabIndex={0} aria-label="Timeline dates. Use left and right arrow keys to scroll."
                onKeyDown={event => {
                  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                  event.preventDefault()
                  setOffset(previous => Math.max(0, previous + (event.key === 'ArrowLeft' ? 1 : -1)))
                }}>{ticks.map((tick, index) => <span key={index}>{tick}</span>)}</div></div>
              {!data && loading && Array.from({ length: 6 }, (_, index) =>
                <div className="row skeleton" aria-hidden="true" key={index}>
                  <span className="skeleton-title" /><div className="track"><span style={{
                    left: `${8 + index * 4}%`,
                    width: `${64 - index * 6}%`,
                  }} /></div>
                </div>
              )}
              {groupKeys.map(key => {
                const group = groups.get(key)!
                const reorderable = key !== todayGroupKey && key !== outsideKey
                const collapsed = Boolean(group.name && collapsedProjects.includes(key))
                const rowsId = `project-rows-${encodeURIComponent(key)}`
                return <div className={group.name ? 'project-area' : undefined} key={key}
                  style={{ '--project-color': group.color } as CSSProperties}>
                {group.name && <button className="project-group" aria-expanded={!collapsed} aria-controls={rowsId}
                  aria-keyshortcuts={reorderable ? 'Alt+ArrowUp Alt+ArrowDown' : undefined} draggable={reorderable}
                  data-drop={dropTarget?.key === key ? dropTarget.after ? 'after' : 'before' : undefined}
                  title={reorderable ? 'Drag to reorder, or press Alt and an arrow key' : undefined}
                  onClick={() => toggleProject(key)}
                  onDragStart={event => {
                    draggedProject.current = key
                    event.dataTransfer.effectAllowed = 'move'
                    event.dataTransfer.setData('text/plain', key)
                  }}
                  onDragOver={event => {
                    if (!reorderable || !draggedProject.current || draggedProject.current === key) return
                    event.preventDefault()
                    event.dataTransfer.dropEffect = 'move'
                    const bounds = event.currentTarget.getBoundingClientRect()
                    setDropTarget({ key, after: event.clientY >= bounds.top + bounds.height / 2 })
                  }}
                  onDragLeave={() => setDropTarget(undefined)}
                  onDragEnd={() => { draggedProject.current = null; setDropTarget(undefined) }}
                  onDrop={event => {
                    event.preventDefault()
                    const source = draggedProject.current
                    const bounds = event.currentTarget.getBoundingClientRect()
                    if (source) reorderProject(source, key, event.clientY >= bounds.top + bounds.height / 2)
                    draggedProject.current = null
                    setDropTarget(undefined)
                  }}
                  onKeyDown={event => {
                    if (!reorderable || !event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
                    const after = event.key === 'ArrowDown'
                    const target = projectKeys[projectKeys.indexOf(key) + (after ? 1 : -1)]
                    if (!target) return
                    event.preventDefault()
                    reorderProject(key, target, after)
                  }}>
                  {reorderable && <span aria-hidden="true" className="group-grip">⠿</span>}
                  <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span><strong>{group.name}</strong><span>{group.issues.length}</span>
                </button>}
                <div id={rowsId} hidden={collapsed}>
                {!collapsed && orderByEmphasis(group.issues, deEmphasized, todayIds).map(issue => {
                const segments = timeline(issue)
                const endDate = issue.completedAt || issue.canceledAt || new Date()
                const firstVisible = segments.findIndex((segment, index) =>
                  position(segments[index + 1]?.at || endDate) > position(segment.at))
                const marked = deEmphasized.has(issuePreferenceKey(issue))
                const inToday = todayIds.has(issue.identifier)
                return <div className="row issue-row" data-today={inToday || undefined} data-de-emphasized={marked || undefined} key={issue.identifier}>
                  <div className="issue-row-header">
                    <button className="issue-name" style={{ '--project-color': issue.project?.color } as CSSProperties} aria-pressed={active?.identifier === issue.identifier} onClick={() => openIssue(issue)}>
                      <code>{issue.identifier}</code>{inToday && <span className="issue-today-label">Today</span>}<PriorityBadge issue={issue} /><span className="issue-title" title={issue.title}>{issue.title}</span>
                      <span className="row-badges">{issue.labels?.map(label => <IssueBadge key={label.id} {...label} />)}</span>
                    </button>
                    <button className="issue-emphasis" aria-label={`De-emphasize ${issue.identifier}`}
                      aria-pressed={marked} title={marked ? 'Restore emphasis' : 'De-emphasize'}
                      onClick={() => toggleEmphasis(issue)}>
                      <span aria-hidden="true">💤</span>
                    </button>
                  </div>
                  <div className="track" data-priority={issue.priority}>
                    {segments.map((segment, index) => {
                      const left = position(segment.at)
                      const right = position(segments[index + 1]?.at || endDate)
                      if (right < left || (right === left && (left === 0 || left === 100))) return null
                      return <button className={`segment ${segment.started ? 'solid' : ''}`} key={index}
                        style={{ left: left + '%', width: (right - left) + '%', '--status': segment.state?.color } as CSSProperties}
                        aria-label={`${issue.identifier} · ${segment.state?.name || 'Unknown status'} · ${issue.priorityLabel}`}
                        title={`${segment.state?.name || 'Unknown status'} · ${issue.priorityLabel} · ${dateFormat.format(new Date(segment.at))}`}
                        onClick={() => openIssue(issue)}>
                        {index === firstVisible && issue.creator && <Avatar person={issue.creator} label="Created by" />}
                      </button>
                    })}
                    {issue.pullRequests.filter(pr => Date.parse(pr.at) >= start && Date.parse(pr.at) <= end).map((pr, index) => {
                      const assignee = pr.assignees?.[0]
                      const person = assignee ?? pr.author
                      const role = assignee ? 'PR assignee' : 'PR author'
                      const label = person ? `${pr.label} · ${role}: ${person.name}` : pr.label
                      return <button key={index} className={`marker${person ? ' has-avatar' : ''}`}
                        style={{ left: position(pr.at) + '%' }} aria-label={`${issue.identifier} · ${label}`}
                        title={`${label} · ${dateFormat.format(new Date(pr.at))}`}
                        onClick={() => openIssue(issue)}>
                        {person && <Avatar person={person} label={role} />}
                      </button>
                    })}
                  </div>
                </div>
                })}
                </div>
              </div>
              })}
            </div>
          </div>
          {(error || (!loading && !visible.length)) && <p className="empty" role="status">{error || 'No issues in this view.'}{error && !data && <> <a href="/?demo">Open demo</a></>}</p>}
        </section>
      </main>
      <TerminalDock open={workspaceTerminalOpen} onOpenChange={setWorkspaceTerminalOpen}
        height={workspaceTerminalHeight} onHeightChange={setWorkspaceTerminalHeight} />
      </div>
      {(todayOpen || (active && !collapsed)) && <div className="pane-divider" role="separator" tabIndex={0}
        aria-label={todayOpen ? "Resize GovUS Today" : "Resize issue details"} aria-orientation="vertical"
        aria-controls={todayOpen ? "today-details" : "issue-details"}
        aria-valuemin={285} aria-valuemax={typeof window === 'undefined' ? 792 : Math.round(window.innerWidth * .55)}
        aria-valuenow={paneWidth}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return
          const panel = document.getElementById(todayOpen ? 'today-details' : 'issue-details')
          paneDrag.current = { id: event.pointerId, x: event.clientX, width: panel?.offsetWidth ?? paneWidth }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onLostPointerCapture={() => { paneDrag.current = null }}
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const width = document.getElementById(todayOpen ? 'today-details' : 'issue-details')?.offsetWidth ?? paneWidth
          resizePane(event.key === 'Home' ? 285 : event.key === 'End' ? window.innerWidth :
            width + (event.key === 'ArrowLeft' ? 24 : -24))
        }} />}
      {todayOpen && <TodayPanel recap={todayRecap} loading={todayLoading}
        reload={() => setTodayRevision(value => value + 1)} close={() => setTodayOpen(false)} />}
      {active && <IssuePanel key={active.identifier} issue={active} collapsed={collapsed || todayOpen}
        deEmphasized={deEmphasized.has(issuePreferenceKey(active))} toggleEmphasis={() => toggleEmphasis(active)}
        terminal={<TerminalDock issueId={active.identifier} open={issueTerminalOpen && !todayOpen}
          height={issueTerminalHeight} onHeightChange={setIssueTerminalHeight}
          ready={issueTerminalSessions.has(active.identifier)}
          onOpenChange={open => {
            if (open) setIssueTerminalSessions(sessions => new Set(sessions).add(active.identifier))
            setIssueTerminalOpen(open)
          }} />}
        close={() => setCollapsed(true)} />}
    </div>
    <footer className="status-bar">
      <span><i className="legend faint" /> Before work</span>
      <span><i className="legend" /> Work started</span>
      <span>◇ Pull request</span>
      <div className="priority-legend" aria-label="Priority border colors">
        <span>Priority</span>
        {['Critical', 'High', 'Medium', 'Low'].map((label, index) =>
          <span key={label} data-priority={index + 1}><i />{label}</span>)}
      </div>
      <div className="status-counts" aria-label="Matching issue counts">
        <span>{visible.length} {visible.length === 1 ? 'issue' : 'issues'}</span>
        <span>{counts.started} active</span>
        <span>{counts.completed} completed</span>
      </div>
    </footer>
  </div>
}
