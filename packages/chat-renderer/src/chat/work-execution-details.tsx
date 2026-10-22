import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { useRef } from 'react'
import { ExpandablePanel } from '../common/expandable-panel.js'
import { useChatFindHighlight } from '../common/useChatFindHighlight.js'
import { chatDisclosureRowClass } from '../ui/classes.js'
import { getWorkDisclosureId } from './timeline-row.js'
import { ToolCallBadges, ToolDiagnostics, ToolResultOutput } from './tool-call-body.js'
import type { WorkExecution } from './work-action-projection.js'
import { getWorkAttention, getWorkStatus, isWorkRunning } from './work-activity.js'

export function ForwardedCallOmissions({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <p role="status" className="thread-meta-text m-0 text-[color:var(--warning)]">
      {count} forwarded {count === 1 ? 'call' : 'calls'} omitted.
    </p>
  )
}

export function WorkExecutionStatus({ execution }: { execution: WorkExecution }) {
  const { message, omittedCalls } = execution
  const attention = getWorkAttention(message)
  const running = isWorkRunning(message)
  const visible =
    attention !== null ||
    running ||
    message.executionStatus === 'pending' ||
    (message.diagnostics?.length ?? 0) > 0 ||
    omittedCalls > 0
  return (
    <div data-message-id={message.id} className={visible ? 'grid min-w-0 gap-1 py-1' : 'min-w-0'}>
      {visible ? (
        <div className="thread-meta-text flex min-w-0 items-center gap-2 text-[color:var(--muted)]">
          <span>{message.toolName}</span>
          <ToolCallBadges message={message} isError={attention === 'error'} isRunning={running} />
        </div>
      ) : null}
      <ToolDiagnostics message={message} />
      <ForwardedCallOmissions count={omittedCalls} />
    </div>
  )
}

function ExecutionTrace({
  execution,
  index,
  findActive,
  findQuery,
}: {
  execution: WorkExecution
  index: number
  findActive: boolean
  findQuery: string
}) {
  const { message, omittedCalls } = execution
  const hasOutput = message.content.length > 0 || (message.images?.length ?? 0) > 0
  const hasNotices = (message.diagnostics?.length ?? 0) > 0 || omittedCalls > 0
  const rootRef = useRef<HTMLDivElement>(null)
  useChatFindHighlight({ active: findActive, query: findQuery, rootRef })
  return (
    <div ref={rootRef} data-message-id={message.id} className="thread-execution-trace">
      <div className="thread-execution-trace-heading">
        <span title={message.toolCallId ?? message.id} className="min-w-0 flex-1 truncate">
          Call {index + 1} · {message.toolName}
        </span>
        <ToolCallBadges
          message={message}
          isError={getWorkAttention(message) === 'error'}
          isRunning={isWorkRunning(message)}
        />
      </div>
      {hasNotices ? (
        <div className="thread-execution-notices">
          <ToolDiagnostics message={message} />
          <ForwardedCallOmissions count={omittedCalls} />
        </div>
      ) : null}
      <div className="thread-execution-part">
        <div className="thread-meta-text font-medium text-[color:var(--muted)]">Input</div>
        {message.args === undefined ? (
          <span className="thread-meta-text text-[color:var(--muted)]">No input recorded.</span>
        ) : (
          <pre className="thread-code thread-execution-input">{message.args}</pre>
        )}
      </div>
      <div className="thread-execution-part">
        <div className="thread-meta-text font-medium text-[color:var(--muted)]">Output</div>
        {hasOutput ? (
          <div className="thread-execution-output">
            <ToolResultOutput message={message} />
          </div>
        ) : (
          <span className="thread-meta-text text-[color:var(--muted)]">No output recorded.</span>
        )}
      </div>
    </div>
  )
}

export function WorkExecutionDetails({
  id,
  executions,
  expanded,
  activeFindMessageId,
  findQuery,
  onToggle,
}: {
  id: string
  executions: WorkExecution[]
  expanded: boolean
  activeFindMessageId: string | null
  findQuery: string
  onToggle: () => void
}) {
  const findWithin = executions.some(({ message }) => message.id === activeFindMessageId)
  const { errors, attentionStatus, runningCount } = getWorkStatus(
    executions.map(({ message }) => message),
  )
  const omitted = executions.some(({ omittedCalls }) => omittedCalls > 0)
  return (
    <div className="thread-execution-details min-w-0">
      <ExpandablePanel
        expanded={expanded || findWithin}
        onToggle={onToggle}
        panelId={`execution-details-${id}`}
        wrapperClassName="min-w-0 max-w-full"
        triggerClassName={`${chatDisclosureRowClass} thread-work-trigger thread-meta-text text-[color:var(--muted)]`}
        bodyClassName="min-w-0 max-w-full py-2"
        header={
          <>
            <span className="min-w-0 flex-1">Details</span>
            {attentionStatus ? (
              <span
                className={
                  errors.length > 0 ? 'text-[color:var(--danger)]' : 'text-[color:var(--warning)]'
                }
              >
                {attentionStatus}
              </span>
            ) : null}
            {runningCount > 0 ? <span>Running</span> : null}
            {omitted ? <span className="text-[color:var(--warning)]">Calls omitted</span> : null}
          </>
        }
      >
        <div className="thread-execution-surface">
          <section
            className={cn('thread-execution-viewport', !findWithin && 'thread-tool-body--bounded')}
            tabIndex={findWithin ? undefined : 0}
            aria-label="Original tool calls"
          >
            {executions.map((execution, index) => (
              <ExecutionTrace
                key={getWorkDisclosureId(execution.message)}
                execution={execution}
                index={index}
                findActive={execution.message.id === activeFindMessageId}
                findQuery={findQuery}
              />
            ))}
          </section>
        </div>
      </ExpandablePanel>
    </div>
  )
}
