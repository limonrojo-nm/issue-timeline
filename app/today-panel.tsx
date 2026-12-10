import { PanelMarkdown } from './panel-markdown.tsx'

export type TodayRecap = {
  markdown?: string
  identifiers?: string[]
  configured?: boolean
  missing?: boolean
  error?: string
}

export function TodayPanel({ recap, loading, reload, close }: {
  recap?: TodayRecap
  loading: boolean
  reload: () => void
  close: () => void
}) {
  return <aside id="today-details" aria-label="GovUS Today" aria-busy={loading}>
    <div className="details-header">
      <div className="panel-header">
        <h2>GovUS Today</h2>
        <button onClick={close}>Close</button>
      </div>
      <button onClick={reload} disabled={loading}>Reload Today</button>
    </div>
    <div className="details-content">
      {loading && <p role="status">Loading Today…</p>}
      {recap?.error && <p role="alert">{recap.error}</p>}
      {recap?.configured === false && <p>Choose your GovUS workspace in desktop Settings.</p>}
      {recap?.missing && <p>No local recap for today. Run <code>/gu-today</code> to export it.</p>}
      {recap?.markdown && <article className="rendered-markdown"><PanelMarkdown>{recap.markdown}</PanelMarkdown></article>}
    </div>
  </aside>
}
