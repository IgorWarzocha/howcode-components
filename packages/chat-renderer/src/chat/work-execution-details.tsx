import { useRef } from 'react'
import { ExpandablePanel } from '../common/expandable-panel.js'
import { useChatFindHighlight } from '../common/useChatFindHighlight.js'
import { chatDisclosureRowClass } from '../ui/classes.js'
import type { ToolDensity } from './chat-presentation-settings.js'
import { getWorkDisclosureId } from './timeline-row.js'
import { ToolCallBadges, ToolCallBody, ToolDiagnostics } from './tool-call-body.js'
import type { WorkExecution } from './work-action-projection.js'
import { getWorkAttention, isWorkRunning } from './work-activity.js'

export function ForwardedCallOmissions({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <p role="status" className="thread-meta-text m-0 text-[color:var(--warning)]">
      {count} forwarded {count === 1 ? 'call' : 'calls'} omitted.
    </p>
  )
}

export function WorkExecutionDetails({
  execution,
  density,
  expanded,
  findActive,
  findQuery,
  onToggle,
}: {
  execution: WorkExecution
  density: ToolDensity
  expanded: boolean
  findActive: boolean
  findQuery: string
  onToggle: () => void
}) {
  const { message, omittedCalls } = execution
  const bounded = density === 'balanced' && !findActive
  const rootRef = useRef<HTMLDivElement>(null)
  useChatFindHighlight({ active: findActive, query: findQuery, rootRef })
  return (
    <div ref={rootRef} data-message-id={message.id} className="thread-execution-details min-w-0">
      <ExpandablePanel
        expanded={expanded || findActive}
        onToggle={onToggle}
        panelId={`execution-details-${getWorkDisclosureId(message)}`}
        wrapperClassName="min-w-0 max-w-full"
        triggerClassName={`${chatDisclosureRowClass} thread-work-trigger thread-meta-text text-[color:var(--muted)]`}
        bodyClassName="min-w-0 max-w-full py-2"
        header={
          <>
            <span className="min-w-0 flex-1 truncate">Execution details · {message.toolName}</span>
            <ToolCallBadges
              message={message}
              isError={getWorkAttention(message) === 'error'}
              isRunning={isWorkRunning(message)}
            />
          </>
        }
      >
        <section
          className={bounded ? 'thread-tool-body--bounded' : undefined}
          tabIndex={bounded ? 0 : undefined}
          aria-label="Original execution input and output"
        >
          <ToolDiagnostics message={message} />
          <ToolCallBody message={message} rawArguments />
        </section>
      </ExpandablePanel>
      <ForwardedCallOmissions count={omittedCalls} />
    </div>
  )
}
