import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import type { ToolPresentationResolution } from '@howaboua/howcode-sdk/tool-renderer'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useRef } from 'react'
import { ExpandablePanel } from '../common/expandable-panel.js'
import { useChatFindHighlight } from '../common/useChatFindHighlight.js'
import { chatDisclosureRowClass } from '../ui/classes.js'
import type { ToolDensity } from './chat-presentation-settings.js'
import { getWorkDisclosureId, isToolCallMessage } from './timeline-row.js'
import { ToolCallBadges, ToolDiagnostics } from './tool-call-body.js'
import { WorkActionBody } from './work-action-body.js'
import {
  getWorkActionLabel,
  getWorkActionPreview,
  getWorkAttention,
  hasWorkActionBody,
  isWorkRunning,
} from './work-activity.js'

export type BodyDisclosure = 'collapsed' | 'preview' | 'expanded'

function getBodyClass(density: ToolDensity, disclosure: BodyDisclosure, findActive: boolean) {
  if (findActive) return 'thread-tool-body--full'
  if (density === 'balanced') return 'thread-tool-body--bounded'
  return disclosure === 'preview' ? 'thread-tool-body--preview' : 'thread-tool-body--full'
}

function WorkActionHeader({
  message,
  title,
  preview,
  hasBody,
  bodyVisible,
  previewing,
  density,
}: {
  message: Message
  title: string
  preview: string | undefined
  hasBody: boolean
  bodyVisible: boolean
  previewing: boolean
  density: ToolDensity
}) {
  const quiet = density === 'compact' && !bodyVisible
  return (
    <>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span
          title={title}
          className={cn(
            'truncate',
            quiet ? 'thread-meta-text text-[color:var(--muted)]' : 'text-[color:var(--text)]',
          )}
        >
          {title}
        </span>
        {!quiet && preview && preview !== title ? (
          <span className="thread-meta-text truncate text-[color:var(--muted)]">{preview}</span>
        ) : null}
      </span>
      <ToolCallBadges
        message={message.role === 'toolResult' ? message : null}
        isError={getWorkAttention(message) === 'error'}
        isRunning={isWorkRunning(message)}
      />
      {hasBody ? (
        <span
          aria-hidden="true"
          className={cn(
            'thread-action-disclosure shrink-0 text-[color:var(--muted)]',
            bodyVisible && !previewing && 'thread-action-disclosure--open',
          )}
        >
          {bodyVisible && !previewing ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
      ) : null}
    </>
  )
}

export function WorkAction({
  message,
  nativeMessageId,
  presentation,
  conversationId,
  density,
  describeToolActivity,
  disclosure,
  onToggle,
  onInteract,
  findActive,
  findQuery,
}: {
  message: Message
  nativeMessageId: string | null
  presentation: ToolPresentationResolution | null
  conversationId: string | null | undefined
  density: ToolDensity
  describeToolActivity: boolean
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
  const previewing = disclosure === 'preview' && !findActive
  const bounded = density === 'balanced' && !findActive
  const hasBody = presentation?.status === 'ready' || hasWorkActionBody(message)
  const bodyVisible = hasBody && (findActive || disclosure !== 'collapsed')
  const { title, labelStyle } = getWorkActionLabel(message, presentation, describeToolActivity)
  const preview =
    presentation?.status === 'ready'
      ? presentation.summary.description
      : bodyVisible
        ? undefined
        : getWorkActionPreview(message)

  return (
    <div
      ref={rootRef}
      data-message-id={nativeMessageId ?? undefined}
      className={cn(
        'thread-work-action min-w-0',
        bodyVisible && isToolCallMessage(message) && 'thread-work-action--surface',
      )}
    >
      <ExpandablePanel
        expanded={bodyVisible}
        onToggle={onToggle}
        panelId={`work-action-${getWorkDisclosureId(message)}`}
        wrapperClassName="min-w-0 max-w-full"
        triggerClassName={cn(
          chatDisclosureRowClass,
          'thread-work-trigger thread-action-trigger thread-body-text',
          isError && 'text-[color:var(--danger)]',
        )}
        bodyClassName="!border-0 min-w-0 max-w-full px-0 py-0"
        interactive={hasBody}
        showChevron={false}
        header={
          <WorkActionHeader
            message={message}
            title={title}
            preview={preview}
            hasBody={hasBody}
            bodyVisible={bodyVisible}
            previewing={previewing}
            density={density}
          />
        }
      >
        <section
          className={cn('thread-tool-body', getBodyClass(density, disclosure, findActive))}
          tabIndex={bounded ? 0 : undefined}
          aria-label={`${title} output`}
        >
          {message.role === 'toolResult' ? <ToolDiagnostics message={message} /> : null}
          <WorkActionBody
            message={message}
            presentation={presentation}
            labelStyle={labelStyle}
            density={density}
            conversationId={conversationId}
            previewing={previewing}
            findActive={findActive}
            findQuery={findQuery}
            onInteract={onInteract}
          />
        </section>
      </ExpandablePanel>
      {presentation?.status === 'error' ? (
        <p role="status" className="thread-meta-text text-[color:var(--danger)]">
          Tool presentation unavailable: {presentation.message}. Raw output is available.
        </p>
      ) : null}
    </div>
  )
}
