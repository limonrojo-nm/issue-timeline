import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function PanelMarkdown({ children }: { children?: string }) {
  return <Markdown skipHtml remarkPlugins={[remarkGfm]} components={{
    img: () => null,
    a: ({ node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
    table: ({ node, ...props }) => <div className="markdown-table" role="region" aria-label="Markdown table" tabIndex={0}>
      <table {...props} />
    </div>,
  }}>{children}</Markdown>
}
