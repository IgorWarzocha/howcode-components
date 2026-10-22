import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import { appToneDangerClass } from '@howaboua/howcode-sdk/ui/typography-scale'
import { getParagraphRenderItems } from '../common/chat-message-utils.js'
import { ToolDiffBlock, ToolDiffSummary } from './tool-diff-block.js'

type ToolCallMessage = Extract<Message, { role: 'toolResult' | 'bashExecution' }>

function ToolArguments({
  args,
  raw,
  findActive,
  onInteract,
}: {
  args: string
  raw: boolean
  findActive: boolean
  onInteract: (() => void) | undefined
}) {
  const body = (
    <pre className="thread-code m-0 overflow-auto whitespace-pre-wrap break-words">{args}</pre>
  )
  if (raw) return body
  return (
    <details
      open={findActive || undefined}
      onToggle={onInteract}
      className="thread-tool-raw-output"
    >
      <summary className="thread-meta-text cursor-pointer text-[color:var(--muted)]">
        Raw arguments
      </summary>
      {body}
    </details>
  )
}

export function ToolDiagnostics({
  message,
}: {
  message: Extract<Message, { role: 'toolResult' }>
}) {
  if (!message.diagnostics?.length) return null
  return (
    <ul className="thread-body-text m-0 grid list-none gap-1 p-0">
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

export function ToolResultOutput({
  message,
}: {
  message: Extract<Message, { role: 'toolResult' }>
}) {
  return (
    <>
      {getParagraphRenderItems(message.content).map(({ key, paragraph }) => (
        <p
          key={key}
          className="thread-code m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
        >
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
    </>
  )
}

export function ToolCallBody({
  message,
  previewing = false,
  findActive = false,
  rawArguments = false,
  onInteract,
}: {
  message: ToolCallMessage
  previewing?: boolean
  findActive?: boolean
  rawArguments?: boolean
  onInteract?: () => void
}) {
  if (message.role === 'toolResult') {
    return (
      <div
        className={
          message.isError
            ? `thread-body-text grid min-w-0 gap-2 ${appToneDangerClass}`
            : 'thread-body-text grid min-w-0 gap-2 text-[color:var(--text)]'
        }
      >
        <ToolDiffBlock message={message} />
        <ToolResultOutput message={message} />
        {message.args && !previewing ? (
          <ToolArguments
            args={message.args}
            raw={rawArguments}
            findActive={findActive}
            onInteract={onInteract}
          />
        ) : null}
      </div>
    )
  }

  return (
    <div className="thread-code grid min-w-0 gap-2 text-[color:var(--text)]">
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
      <div className="thread-meta-text text-[color:var(--muted)]">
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
  const status = message?.executionStatus
  const executionLabel =
    status === 'pending'
      ? 'Pending'
      : status === 'aborted'
        ? 'Aborted'
        : status === 'interrupted'
          ? 'Interrupted'
          : null
  return (
    <>
      {isError ? (
        <span className={`thread-meta-text shrink-0 ${appToneDangerClass}`}>Error</span>
      ) : null}
      {warningCount > 0 ? (
        <span className="thread-meta-text shrink-0 text-[color:var(--warning)]">
          {warningCount} {warningCount === 1 ? 'warning' : 'warnings'}
        </span>
      ) : null}
      {message ? <ToolDiffSummary message={message} /> : null}
      {executionLabel ? (
        <span className="thread-meta-text shrink-0 text-[color:var(--muted)]">
          {executionLabel}
        </span>
      ) : null}
      {isRunning ? (
        <span className="thread-meta-text shrink-0 text-[color:var(--accent)]">Running</span>
      ) : null}
    </>
  )
}
