import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import type { ToolPresentationResolution } from '@howaboua/howcode-sdk/tool-renderer'
import { appTypeMetaClass, appTypeSmallClass } from '@howaboua/howcode-sdk/ui/typography-scale'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { useRef } from 'react'
import { ExpandablePanel } from '../common/expandable-panel.js'
import { useChatFindHighlight } from '../common/useChatFindHighlight.js'
import { processLedgerRowClass, processLedgerRowExpandedClass } from '../ui/classes.js'
import { getWorkDisclosureId, isToolCallMessage } from './timeline-row.js'
import { ToolCallBadges, ToolDiagnostics } from './tool-call-body.js'
import type { ToolDensity } from './tool-density.js'
import { WorkActionBody } from './work-action-body.js'
import { getWorkActionPreview, getWorkActionTitle, getWorkAttention } from './work-activity.js'

export type BodyDisclosure = 'collapsed' | 'preview' | 'expanded'

function getBodyClass(density: ToolDensity, disclosure: BodyDisclosure, findActive: boolean) {
  if (findActive) return 'thread-tool-body--full'
  if (density === 'balanced') return 'thread-tool-body--bounded'
  return disclosure === 'preview' ? 'thread-tool-body--preview' : 'thread-tool-body--full'
}

export function WorkAction({
  message,
  presentation,
  conversationId,
  density,
  disclosure,
  onToggle,
  onInteract,
  findActive,
  findQuery,
}: {
  message: Message
  presentation: ToolPresentationResolution | null
  conversationId: string | null | undefined
  density: ToolDensity
  disclosure: BodyDisclosure
  onToggle: () => void
  onInteract: () => void
  findActive: boolean
  findQuery: string
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  useChatFindHighlight({
    active: findActive && isToolCallMessage(message),
    query: findQuery,
    rootRef,
  })
  const isError = getWorkAttention(message) === 'error'
  const isRunning = message.role === 'toolResult' && Boolean(message.running)
  const previewing = disclosure === 'preview' && !findActive
  const bounded = density === 'balanced' && !findActive
  const title =
    presentation?.status === 'ready' ? presentation.summary.title : getWorkActionTitle(message)
  const preview =
    presentation?.status === 'ready'
      ? presentation.summary.description
      : getWorkActionPreview(message)

  return (
    <div ref={rootRef} data-message-id={message.id} className="min-w-0">
      <ExpandablePanel
        expanded={findActive || disclosure !== 'collapsed'}
        onToggle={onToggle}
        panelId={`work-action-${getWorkDisclosureId(message)}`}
        wrapperClassName="min-w-0 max-w-full overflow-hidden rounded-lg"
        triggerClassName={cn(processLedgerRowClass, isError && 'text-[color:var(--danger)]')}
        bodyClassName="!border-0 min-w-0 max-w-full px-0 py-0"
        {...(previewing ? { ariaLabel: `Expand full ${title} output` } : {})}
        header={
          <>
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span className={`${appTypeSmallClass} break-words text-[color:var(--muted)]`}>
                {title}
              </span>
              <span
                className={`min-w-0 flex-[1_1_12rem] truncate ${appTypeMetaClass} text-[color:var(--muted-2)]`}
              >
                {preview}
              </span>
            </span>
            <ToolCallBadges
              message={message.role === 'toolResult' ? message : null}
              isError={isError}
              isRunning={isRunning}
            />
          </>
        }
      >
        <section
          className={cn(
            processLedgerRowExpandedClass,
            'thread-tool-body',
            getBodyClass(density, disclosure, findActive),
          )}
          tabIndex={bounded ? 0 : undefined}
          aria-label={`${title} output`}
        >
          {message.role === 'toolResult' ? <ToolDiagnostics message={message} /> : null}
          <WorkActionBody
            message={message}
            presentation={presentation}
            conversationId={conversationId}
            previewing={previewing}
            findActive={findActive}
            findQuery={findQuery}
            onInteract={onInteract}
          />
        </section>
        {previewing ? (
          <button
            type="button"
            className={`thread-tool-expand ${processLedgerRowClass} ${appTypeMetaClass}`}
            onClick={onToggle}
          >
            Expand full output
          </button>
        ) : null}
      </ExpandablePanel>
      {presentation?.status === 'error' ? (
        <p role="status" className={`${appTypeMetaClass} px-2 text-[color:var(--danger)]`}>
          Tool presentation unavailable: {presentation.message}. Raw output is available.
        </p>
      ) : null}
    </div>
  )
}
