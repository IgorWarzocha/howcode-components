import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import {
  appToneDangerClass,
  appToneSubtleClass,
  appTypeCodeClass,
  appTypeGroupTextClass,
  appTypeTinyStrongClass,
} from '@howaboua/howcode-sdk/ui/typography-scale'
import { getParagraphRenderItems } from '../common/chat-message-utils.js'
import { processLedgerDetailBlockClass } from '../ui/classes.js'
import { ToolDiffBlock, ToolDiffSummary } from './tool-diff-block.js'

type ToolCallMessage = Extract<Message, { role: 'toolResult' | 'bashExecution' }>

export function ToolDiagnostics({
  message,
}: {
  message: Extract<Message, { role: 'toolResult' }>
}) {
  if (!message.diagnostics?.length) return null
  return (
    <ul className={`m-0 grid list-none gap-1 p-0 ${appTypeGroupTextClass}`}>
      {message.diagnostics.map((diagnostic) => (
        <li
          key={`${diagnostic.severity}:${diagnostic.code ?? ''}:${diagnostic.message}`}
          className={
            diagnostic.severity === 'error'
              ? 'text-[color:var(--danger)]'
              : diagnostic.severity === 'warn'
                ? 'text-[color:var(--warning)]'
                : 'text-[color:var(--muted)]'
          }
        >
          <strong>
            {diagnostic.severity === 'warn'
              ? 'Warning'
              : diagnostic.severity === 'error'
                ? 'Error'
                : 'Info'}
          </strong>
          {diagnostic.code ? ` (${diagnostic.code})` : ''}: {diagnostic.message}
        </li>
      ))}
    </ul>
  )
}

export function ToolCallBody({ message }: { message: ToolCallMessage }) {
  if (message.role === 'toolResult') {
    return (
      <div
        className={
          message.isError
            ? `grid min-w-0 gap-2 ${appTypeGroupTextClass} ${appToneDangerClass}`
            : `grid min-w-0 gap-2 ${appTypeGroupTextClass} ${appToneSubtleClass}`
        }
      >
        {message.args ? (
          <div className={processLedgerDetailBlockClass}>
            <div
              className={`${appTypeTinyStrongClass} tracking-[0.08em] text-[color:var(--muted-2)]/70 uppercase`}
            >
              Arguments
            </div>
            <pre className="m-0 max-h-44 overflow-auto whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {message.args}
            </pre>
          </div>
        ) : null}
        <ToolDiffBlock message={message} />
        {getParagraphRenderItems(message.content).map(({ key, paragraph }) => (
          <p key={key} className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {paragraph}
          </p>
        ))}
        {message.images && message.images.length > 0 ? (
          <div className="grid min-w-0 gap-2">
            {message.images.map((image) => (
              <img
                key={image.src}
                src={image.src}
                alt={image.alt}
                className="max-h-[420px] max-w-full rounded-lg border border-[rgba(169,178,215,0.12)] bg-[rgba(255,255,255,0.03)] object-contain"
              />
            ))}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className={`grid min-w-0 gap-2 ${appTypeCodeClass} text-[color:var(--muted-2)]/84`}>
      <div className="whitespace-pre-wrap break-all text-[color:var(--muted-2)]/88">
        $ {message.command}
      </div>
      {message.output.length > 0 ? (
        <div className="grid min-w-0 gap-1 whitespace-pre-wrap break-all [overflow-wrap:anywhere]">
          {message.output.map((line) => (
            <p key={line} className="m-0 min-w-0">
              {line}
            </p>
          ))}
        </div>
      ) : (
        <div className="text-[color:var(--muted-2)]/80">No output</div>
      )}
      <div className="text-[color:var(--muted-2)]/80">
        exit {message.exitCode ?? '?'}
        {message.cancelled ? ' · cancelled' : ''}
        {message.truncated ? ' · truncated' : ''}
      </div>
    </div>
  )
}

export function ToolCallBadges({
  message,
  isError,
  isRunning,
}: {
  message: Extract<Message, { role: 'toolResult' }> | null
  isError: boolean
  isRunning: boolean
}) {
  const warningCount =
    message?.diagnostics?.filter((diagnostic) => diagnostic.severity === 'warn').length ?? 0
  return (
    <>
      {isError ? (
        <span className={`shrink-0 ${appTypeTinyStrongClass} ${appToneDangerClass}`}>Error</span>
      ) : null}
      {warningCount > 0 ? (
        <span className={`shrink-0 ${appTypeTinyStrongClass} text-[color:var(--warning)]`}>
          {warningCount} {warningCount === 1 ? 'warning' : 'warnings'}
        </span>
      ) : null}
      {message ? <ToolDiffSummary message={message} /> : null}
      {isRunning ? (
        <span className={`shrink-0 ${appTypeTinyStrongClass} text-[color:var(--accent)]`}>
          Running
        </span>
      ) : null}
    </>
  )
}
