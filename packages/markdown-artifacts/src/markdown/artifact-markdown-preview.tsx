import {
  appToneTextClass,
  appTypeCodeClass,
  appTypeReadableStrongClass,
  appTypeSectionTitleClass,
} from '@howaboua/howcode-sdk/ui/typography-scale'
import ReactMarkdown from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'
import { artifactMarkdownPreviewClass } from '../classes.js'

export function HistoricalMarkdownPreview({ content }: { content: string }) {
  return (
    <div className={artifactMarkdownPreviewClass}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={{
          h1: ({ children }) => (
            <h1 className={`mb-3 ${appTypeReadableStrongClass} ${appToneTextClass}`}>{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className={`mt-5 mb-2 ${appTypeReadableStrongClass} ${appToneTextClass}`}>
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className={`mt-4 mb-2 ${appTypeSectionTitleClass} ${appToneTextClass}`}>
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="my-2 text-[color:var(--text)]/92">{children}</p>,
          ul: ({ children }) => <ul className="my-2 list-disc pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="my-2 list-decimal pl-5">{children}</ol>,
          li: ({ children }) => <li className="my-1 text-[color:var(--text)]/92">{children}</li>,
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto">
              <table className="w-full border-collapse text-left">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-[color:var(--border)] px-3 py-2 font-semibold">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-[color:var(--border)] px-3 py-2">{children}</td>
          ),
          a: ({ children, href }) => (
            <a
              className="text-[color:var(--accent)] underline underline-offset-2"
              href={href}
              target={href?.startsWith('http') ? '_blank' : undefined}
              rel="noopener noreferrer"
            >
              {children}
            </a>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-3 border-l border-[color:var(--border)]/80 pl-4 text-[color:var(--muted)]">
              {children}
            </blockquote>
          ),
          code: ({ children }) => (
            <code
              className={`${appTypeCodeClass} rounded-md bg-[color:var(--inline-code-bg)] px-1 py-0.5 text-[color:var(--inline-code-text)]`}
            >
              {children}
            </code>
          ),
          pre: ({ children }) => (
            <pre
              className={`my-3 overflow-auto rounded-md bg-[color:var(--code-block-bg)] p-3 ${appTypeCodeClass} ${appToneTextClass}`}
            >
              {children}
            </pre>
          ),
          hr: () => <hr className="my-5 border-0 border-t border-[color:var(--border)]/70" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
