import { useEffect, useRef, useState } from 'react'

declare global {
  interface Window {
    openTimelineTerminal?: (issueId: string) => Promise<boolean>
    layoutTimelineTerminal?: (issueId: string, bounds: { x: number; y: number; width: number; height: number } | null) => void
  }
}

export function TerminalDock({ issueId = '', open, ready = open, height, onOpenChange, onHeightChange }: {
  issueId?: string
  open: boolean
  ready?: boolean
  height?: number
  onOpenChange: (open: boolean) => void
  onHeightChange: (height?: number) => void
}) {
  const [available, setAvailable] = useState(false)
  const [opening, setOpening] = useState(false)
  const surface = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; height: number } | null>(null)
  const label = issueId ? `${issueId} terminal` : 'Workspace terminal'
  const id = issueId ? `terminal-${issueId}` : 'workspace-terminal'

  useEffect(() => setAvailable(Boolean(window.openTimelineTerminal)), [])
  useEffect(() => {
    const node = surface.current
    if (!open || !ready || !node) return
    function layout() {
      const rect = node!.getBoundingClientRect()
      window.layoutTimelineTerminal?.(issueId, {
        x: Math.round(rect.x), y: Math.round(rect.y),
        width: Math.round(rect.width), height: Math.round(rect.height),
      })
    }
    const observer = new ResizeObserver(layout)
    observer.observe(node)
    window.addEventListener('resize', layout)
    layout()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', layout)
      window.layoutTimelineTerminal?.(issueId, null)
    }
  }, [available, issueId, open, ready])

  async function start() {
    setOpening(true)
    try {
      if (await window.openTimelineTerminal?.(issueId)) onOpenChange(true)
    } finally {
      setOpening(false)
    }
  }

  function resize(value: number) {
    const limit = window.innerHeight * (window.innerWidth <= 700 ? .26 : .65)
    onHeightChange(Math.round(Math.max(65, Math.min(value, limit))))
  }

  if (!available) return null
  return <section className="terminal-dock" aria-label={label}>
    {open && <div className="terminal-resize" role="separator" aria-orientation="horizontal"
      aria-label={`Resize ${label}`} aria-controls={id} aria-valuenow={height}
      aria-valuetext={height ? `${height} pixels` : 'Default height'} tabIndex={0}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || !surface.current) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { y: event.clientY, height: surface.current.offsetHeight }
      }}
      onPointerMove={event => {
        if (drag.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
          resize(drag.current.height + drag.current.y - event.clientY)
        }
      }}
      onLostPointerCapture={() => { drag.current = null }}
      onDoubleClick={() => onHeightChange(undefined)}
      onKeyDown={event => {
        if (!surface.current || !['ArrowUp', 'ArrowDown', 'Home'].includes(event.key)) return
        event.preventDefault()
        if (event.key === 'Home') onHeightChange(undefined)
        else resize(surface.current.offsetHeight + (event.key === 'ArrowUp' ? 24 : -24))
      }} />}
    <div className="terminal-dock-toolbar">
      <button type="button" onClick={() => open ? onOpenChange(false) : void start()} disabled={opening}
        aria-label={`${open ? 'Hide' : 'Open'} ${label}`} title={`${open ? 'Hide' : 'Open'} ${label}`}
        aria-expanded={open} aria-controls={open ? id : undefined}>
        <span aria-hidden="true">{open ? '⌄' : '›_'}</span>
      </button>
      {open && <span>{label}</span>}
    </div>
    {open && <div className={ready ? 'terminal-surface' : 'terminal-surface terminal-empty'}
      id={id} ref={surface} style={{ height }}>
      {!ready && <button type="button" onClick={() => void start()} disabled={opening}>Start terminal</button>}
    </div>}
  </section>
}
