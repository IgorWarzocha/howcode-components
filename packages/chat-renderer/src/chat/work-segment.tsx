import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { ExpandablePanel } from '../common/expandable-panel.js'
import { useRendererHost } from '../renderer-host.js'
import { chatDisclosureRowClass } from '../ui/classes.js'
import { getWorkDisclosureId } from './timeline-row.js'
import type { ToolDensity } from './tool-density.js'
import { type BodyDisclosure, WorkAction } from './work-action.js'
import {
  getActivitySummary,
  getWorkActionPreview,
  getWorkActionTitle,
  getWorkAttention,
  getWorkStatus,
} from './work-activity.js'

type WorkSegmentProps = {
  id: string
  conversationId: string | null | undefined
  messages: Message[]
  density: ToolDensity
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
  expanded,
  running,
  activeFindMessageId,
  findQuery,
  onToggleGroupExpanded,
  onDisclosureChange,
}: WorkSegmentProps) {
  const { conversationRenderer } = useRendererHost()
  const [aggregateExpanded, setAggregateExpanded] = useState<boolean | undefined>()
  const [disclosures, setDisclosures] = useState<Record<string, BodyDisclosure>>({})
  const findWithin = messages.some((message) => message.id === activeFindMessageId)
  const { errors, attentionMessages, runningCount, status } = getWorkStatus(messages)
  const actions = messages.map((message) => ({
    message,
    disclosureId: getWorkDisclosureId(message),
    presentation:
      message.role === 'toolResult' ? (conversationRenderer.describeTool?.(message) ?? null) : null,
  }))
  const summary = getActivitySummary(messages.map(getWorkActionTitle))
  const inputLabel = messages.find((message) => message.role === 'user')?.input?.semantics?.label
  const groupExpanded = expanded || findWithin
  const compact = density === 'compact'
  const actionsExpanded = !compact || findWithin || Boolean(aggregateExpanded)

  return (
    <div className="thread-work-segment min-w-0" data-work-segment-id={id}>
      <ExpandablePanel
        expanded={groupExpanded}
        onToggle={onToggleGroupExpanded}
        panelId={`work-segment-${id}`}
        wrapperClassName="min-w-0 max-w-full"
        triggerClassName={`${chatDisclosureRowClass} thread-work-trigger thread-body-text`}
        bodyClassName="!border-0 min-w-0 max-w-full px-0 py-1"
        header={
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[color:var(--muted)]">
            <span>{running || runningCount > 0 ? 'Working' : 'Worked'}</span>
            {inputLabel ? <span className="min-w-0 break-words">{inputLabel}</span> : null}
            <span
              className={cn('thread-meta-text', errors.length > 0 && 'text-[color:var(--danger)]')}
            >
              {status}
            </span>
          </span>
        }
      >
        {compact ? (
          <button
            type="button"
            className={`${chatDisclosureRowClass} thread-work-trigger thread-meta-text flex w-full items-center gap-2 text-[color:var(--muted)]`}
            aria-expanded={actionsExpanded}
            aria-controls={`work-activity-${id}`}
            onClick={() => {
              onDisclosureChange()
              setAggregateExpanded(!actionsExpanded)
            }}
          >
            <span className="min-w-0 break-words">{summary}</span>
            <span aria-hidden="true" className="shrink-0">
              {actionsExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </span>
          </button>
        ) : null}
        {actionsExpanded ? (
          <div id={`work-activity-${id}`} className="thread-work-actions">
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
        ) : null}
      </ExpandablePanel>
      {groupExpanded && actionsExpanded
        ? null
        : attentionMessages.map((message) => (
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
                setAggregateExpanded(true)
                setDisclosures((current) => ({
                  ...current,
                  [getWorkDisclosureId(message)]: 'expanded',
                }))
              }}
            >
              <span className="shrink-0">
                {getWorkAttention(message) === 'error' ? 'Error' : 'Warning'} ·{' '}
                {getWorkActionTitle(message)}
              </span>
              <span className="truncate">{getWorkActionPreview(message)}</span>
            </button>
          ))}
    </div>
  )
}
