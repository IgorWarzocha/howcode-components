import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { ExpandablePanel } from '../common/expandable-panel.js'
import { useRendererHost } from '../renderer-host.js'
import { chatDisclosureRowClass } from '../ui/classes.js'
import type { ToolDensity } from './chat-presentation-settings.js'
import { getWorkDisclosureId } from './timeline-row.js'
import { type BodyDisclosure, WorkAction } from './work-action.js'
import {
  getWorkActionLabel,
  getWorkActionPreview,
  getWorkAttention,
  getWorkStatus,
} from './work-activity.js'
import { WorkElapsed } from './work-elapsed.js'

type WorkSegmentProps = {
  id: string
  conversationId: string | null | undefined
  messages: Message[]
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

export function WorkSegment({
  id,
  conversationId,
  messages,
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
  const { conversationRenderer } = useRendererHost()
  const [disclosures, setDisclosures] = useState<Record<string, BodyDisclosure>>({})
  const findWithin = messages.some((message) => message.id === activeFindMessageId)
  const { errors, runningCount, attentionStatus, status } = getWorkStatus(messages)
  const actions = messages.map((message) => ({
    message,
    disclosureId: getWorkDisclosureId(message),
    presentation:
      message.role === 'toolResult' ? (conversationRenderer.describeTool?.(message) ?? null) : null,
  }))
  const attentionActions = actions.filter(({ message }) => getWorkAttention(message) !== null)
  const inputLabel = messages.find((message) => message.role === 'user')?.input?.semantics?.label
  const groupExpanded = expanded || findWithin
  const compact = density === 'compact'
  const visibleStatus = compact ? attentionStatus : status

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
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[color:var(--muted)]">
            <span className="inline-flex items-baseline gap-1">
              <span>{running || runningCount > 0 ? 'Working' : 'Worked'}</span>
              <WorkElapsed messages={messages} observedNowMs={workObservedNowMs} />
            </span>
            {compact ? (
              <span aria-hidden="true">
                {groupExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </span>
            ) : null}
            {!compact && inputLabel ? (
              <span className="min-w-0 break-words">{inputLabel}</span>
            ) : null}
            {visibleStatus ? (
              <span
                className={cn(
                  'thread-meta-text',
                  errors.length > 0 && 'text-[color:var(--danger)]',
                )}
              >
                {visibleStatus}
              </span>
            ) : null}
          </span>
        }
      >
        <div className={cn('thread-work-actions', compact && 'thread-work-actions--compact')}>
          {actions.map(({ message, disclosureId, presentation }) => {
            const disclosure =
              disclosures[disclosureId] ?? (density === 'detailed' ? 'preview' : 'collapsed')
            return (
              <WorkAction
                key={disclosureId}
                message={message}
                presentation={presentation}
                conversationId={conversationId}
                density={density}
                describeToolActivity={describeToolActivity}
                disclosure={disclosure}
                findActive={message.id === activeFindMessageId}
                findQuery={findQuery}
                onInteract={onDisclosureChange}
                onToggle={() => {
                  onDisclosureChange()
                  setDisclosures((current) => ({
                    ...current,
                    [disclosureId]:
                      disclosure === 'expanded'
                        ? density === 'detailed'
                          ? 'preview'
                          : 'collapsed'
                        : 'expanded',
                  }))
                }}
              />
            )
          })}
        </div>
      </ExpandablePanel>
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
                if (!groupExpanded) onToggleGroupExpanded()
                setDisclosures((current) => ({
                  ...current,
                  [getWorkDisclosureId(message)]: 'expanded',
                }))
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
