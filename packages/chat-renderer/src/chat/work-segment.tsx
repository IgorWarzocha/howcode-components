import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { ExpandablePanel } from '../common/expandable-panel.js'
import { chatDisclosureRowClass } from '../ui/classes.js'
import type { ToolDensity } from './chat-presentation-settings.js'
import { getWorkDisclosureId } from './timeline-row.js'
import { type BodyDisclosure, WorkAction } from './work-action.js'
import type { WorkProjection } from './work-action-projection.js'
import {
  getWorkActionLabel,
  getWorkActionPreview,
  getWorkAttention,
  getWorkStatus,
} from './work-activity.js'
import { WorkElapsed } from './work-elapsed.js'
import { ForwardedCallOmissions, WorkExecutionDetails } from './work-execution-details.js'

type WorkSegmentProps = {
  id: string
  conversationId: string | null | undefined
  messages: Message[]
  projection: WorkProjection
  disclosures: Record<string, BodyDisclosure>
  onSetDisclosure: (id: string, disclosure: BodyDisclosure) => void
  density: ToolDensity
  describeToolActivity: boolean
  workObservedNowMs: number | undefined
  expanded: boolean
  running: boolean
  activeFindMessageId: string | null
  findQuery: string
  onToggleGroupExpanded: () => void
  onDisclosureChange: () => void
}

function nextDisclosure(disclosure: BodyDisclosure, density: ToolDensity): BodyDisclosure {
  if (disclosure !== 'expanded') return 'expanded'
  return density === 'detailed' ? 'preview' : 'collapsed'
}

function WorkSegmentHeader({
  messages,
  statusMessages,
  observedNowMs,
  running,
  expanded,
  compact,
}: {
  messages: Message[]
  statusMessages: Message[]
  observedNowMs: number | undefined
  running: boolean
  expanded: boolean
  compact: boolean
}) {
  const { errors, runningCount, attentionStatus, status } = getWorkStatus(statusMessages)
  const inputLabel = messages.find((message) => message.role === 'user')?.input?.semantics?.label
  const visibleStatus = compact ? attentionStatus : status
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[color:var(--muted)]">
      <span className="inline-flex items-baseline gap-1">
        <span>{running || runningCount > 0 ? 'Working' : 'Worked'}</span>
        <WorkElapsed messages={messages} observedNowMs={observedNowMs} />
      </span>
      {compact ? (
        <span aria-hidden="true">
          {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </span>
      ) : null}
      {!compact && inputLabel ? <span className="min-w-0 break-words">{inputLabel}</span> : null}
      {visibleStatus ? (
        <span className={cn('thread-meta-text', errors.length > 0 && 'text-[color:var(--danger)]')}>
          {visibleStatus}
        </span>
      ) : null}
    </span>
  )
}

export function WorkSegment({
  id,
  conversationId,
  messages,
  projection,
  disclosures,
  onSetDisclosure,
  density,
  describeToolActivity,
  workObservedNowMs,
  expanded,
  running,
  activeFindMessageId,
  findQuery,
  onToggleGroupExpanded,
  onDisclosureChange,
}: WorkSegmentProps) {
  const findWithin = messages.some((message) => message.id === activeFindMessageId)
  const { actions, executions, attentionActions, statusMessages, hasOmissions } = projection
  const groupExpanded = expanded || findWithin
  const compact = density === 'compact'

  return (
    <div className="thread-work-segment min-w-0" data-work-segment-id={id}>
      <ExpandablePanel
        expanded={groupExpanded}
        onToggle={onToggleGroupExpanded}
        panelId={`work-segment-${id}`}
        wrapperClassName="min-w-0 max-w-full"
        triggerClassName={`${chatDisclosureRowClass} thread-work-trigger ${compact ? 'thread-meta-text' : 'thread-body-text'}`}
        bodyClassName="!border-0 min-w-0 max-w-full px-0 py-1"
        showChevron={!compact}
        header={
          <WorkSegmentHeader
            messages={messages}
            statusMessages={statusMessages}
            observedNowMs={workObservedNowMs}
            running={running}
            expanded={groupExpanded}
            compact={compact}
          />
        }
      >
        <div className={cn('thread-work-actions', compact && 'thread-work-actions--compact')}>
          {actions.map(({ message, nativeMessageId, presentation, omittedCalls }) => {
            const disclosureId = getWorkDisclosureId(message)
            const disclosure =
              disclosures[disclosureId] ?? (density === 'detailed' ? 'preview' : 'collapsed')
            return (
              <Fragment key={disclosureId}>
                <WorkAction
                  message={message}
                  nativeMessageId={nativeMessageId}
                  presentation={presentation}
                  conversationId={conversationId}
                  density={density}
                  describeToolActivity={describeToolActivity}
                  disclosure={disclosure}
                  findActive={
                    activeFindMessageId !== null && nativeMessageId === activeFindMessageId
                  }
                  findQuery={findQuery}
                  onInteract={onDisclosureChange}
                  onToggle={() => {
                    onSetDisclosure(disclosureId, nextDisclosure(disclosure, density))
                  }}
                />
                <ForwardedCallOmissions count={omittedCalls} />
              </Fragment>
            )
          })}
          {executions.map((execution) => {
            const disclosureId = getWorkDisclosureId(execution.message)
            const executionExpanded = disclosures[disclosureId] === 'expanded'
            return (
              <WorkExecutionDetails
                key={disclosureId}
                execution={execution}
                density={density}
                expanded={executionExpanded}
                findActive={execution.message.id === activeFindMessageId}
                findQuery={findQuery}
                onToggle={() => {
                  onSetDisclosure(disclosureId, executionExpanded ? 'collapsed' : 'expanded')
                }}
              />
            )
          })}
        </div>
      </ExpandablePanel>
      {!groupExpanded && hasOmissions ? (
        <p role="status" className="thread-meta-text m-0 text-[color:var(--warning)]">
          Some forwarded calls were omitted. Open Work for details.
        </p>
      ) : null}
      {groupExpanded
        ? null
        : attentionActions.map(({ message, presentation }) => (
            <button
              key={getWorkDisclosureId(message)}
              type="button"
              className={cn(
                chatDisclosureRowClass,
                'thread-work-trigger thread-meta-text',
                'flex w-full gap-2',
                getWorkAttention(message) === 'error'
                  ? 'text-[color:var(--danger)]'
                  : 'text-[color:var(--warning)]',
              )}
              onClick={() => {
                onToggleGroupExpanded()
                onSetDisclosure(getWorkDisclosureId(message), 'expanded')
              }}
            >
              <span className="min-w-0 truncate">
                {getWorkAttention(message) === 'error' ? 'Error' : 'Warning'} ·{' '}
                {getWorkActionLabel(message, presentation, describeToolActivity).title}
              </span>
              <span className="truncate">{getWorkActionPreview(message)}</span>
            </button>
          ))}
    </div>
  )
}
