import { useEffect, useState } from 'react'
import { getJson } from '../lib/http.ts'
import { PanelMarkdown } from './panel-markdown.tsx'

type Context = { markdown?: string; missing?: boolean; configured?: boolean; error?: string }

export function IssueContext({ identifier }: { identifier: string }) {
  const [lang, setLang] = useState<'en' | 'es'>('en')
  const [result, setResult] = useState<{ lang: 'en' | 'es'; context: Context }>()
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams({ id: identifier, lang })
    getJson<Context>(`/api/issue/context?${query}`, controller.signal)
      .then(context => {
        if (!controller.signal.aborted) setResult({ lang, context })
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ lang, context: { error: error.message } })
      })
    return () => controller.abort()
  }, [identifier, lang, revision])

  const context = result?.lang === lang ? result.context : undefined
  function reload() {
    setResult(undefined)
    setRevision(value => value + 1)
  }

  return <>
    <div className="languages" role="group" aria-label="Context language">
      <button aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
      <button aria-pressed={lang === 'es'} onClick={() => setLang('es')}>Español</button>
      <button onClick={reload}>Reload context</button>
    </div>
    {!context ? <p role="status">Loading context…</p> :
      context.error ? <p role="alert">{context.error}</p> :
      context.configured === false ? <p>Choose a Context folder in desktop Settings or set <code>TIMELINE_CONTEXT_DIR</code> before starting the server.</p> :
      context.missing ? <div>
        <p role="status">No context document in this language.</p>
        <p>Save a Markdown brief as <code>{identifier.toLowerCase()}.{lang}.md</code> in the Context folder. Include the issue’s goal, acceptance criteria, relevant code and pull requests, key decisions, and open questions or next steps.</p>
      </div> :
      <article className="rendered-markdown" lang={lang}><PanelMarkdown>{context.markdown}</PanelMarkdown></article>}
  </>
}
