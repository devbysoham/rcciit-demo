import { useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import { Icon } from './Icons'

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractText).join('')
  if (node && typeof node === 'object' && 'props' in node) {
    return extractText((node as { props?: { children?: ReactNode } }).props?.children)
  }
  return ''
}

function PreBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    const raw = extractText(children)
    void navigator.clipboard.writeText(raw)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="group relative my-3">
      <button
        type="button"
        onClick={handleCopy}
        className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1 rounded-md border border-white/15 bg-slate-900/85 px-2 py-1 text-[11px] font-medium text-slate-200 opacity-85 transition hover:border-cyan-400/50 hover:text-cyan-300 group-hover:opacity-100"
      >
        <Icon name={copied ? 'check' : 'copy'} className="size-3" />
        {copied ? 'Copied' : 'Copy'}
      </button>
      <pre>{children}</pre>
    </div>
  )
}

export function MarkdownView({ content }: { content: string }) {
  return (
    <div className="prose-learnly break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          pre: ({ children }) => <PreBlock>{children}</PreBlock>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
