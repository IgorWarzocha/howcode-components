import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import { compactIconButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { appTypeSmallClass } from '@howaboua/howcode-sdk/ui/typography-scale'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { ArrowDownToLine, ListCollapse } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ConversationContent as InstalledConversationContent,
  useRendererHost,
} from '../renderer-host.js'
import { WORKSPACE_RAIL_GRID_CLASS, WORKSPACE_RAIL_ROOT_CLASS } from '../ui/layout.js'
import { buildTimelineRows } from './buildTimelineRows.js'
import { ChatFindBar } from './chat-find-bar.js'
import { chatScrollableAreaClass } from './chat-layout.js'
import { getTimelineRowMessageIds } from './chat-message-ids.js'
import { useChatPresentationSettings } from './chat-presentation-settings.js'
import { ChatTimelineRow } from './chat-timeline-row.js'
import { buildChatTimelineState } from './chat-timeline-state.js'
import { reconcileCollapsedRowIds } from './reconcileCollapsedRowIds.js'
import type { TimelineRow } from './timeline-row.js'
import { useChatFindNavigation } from './useChatFindNavigation.js'
import { useChatTimelineScroll } from './useChatTimelineScroll.js'
import type { BodyDisclosure } from './work-action.js'
import { projectTimelineWork } from './work-action-projection.js'
import { useWorkObservedTime } from './work-elapsed.js'

type ChatTimelineProps = {
  messages: Message[]
  previousMessageCount: number
  isStreaming: boolean
  hostObservedAtMs?: number | undefined
  isCompacting: boolean
  composerLayoutVersion: number
  composerOverlayHeight?: number
  conversationId?: string | null | undefined
  onLoadEarlierMessages: () => void
  onLoadAroundMessage?: ((targetHistoryCompactions: number) => void) | undefined
}

const timelineQuickActionButtonClass =
  'pointer-events-auto h-6 w-6 shrink-0 rounded-full bg-[color:var(--panel-2)] hover:bg-[color:var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-45'

export function ChatTimeline({
  messages,
  previousMessageCount,
  isStreaming,
  hostObservedAtMs,
  isCompacting,
  composerLayoutVersion,
  composerOverlayHeight = 0,
  conversationId,
  onLoadEarlierMessages,
  onLoadAroundMessage,
}: ChatTimelineProps) {
  const { density, describeToolActivity } = useChatPresentationSettings()
  const { conversationRenderer } = useRendererHost()
  const workObservedNowMs = useWorkObservedTime(messages, hostObservedAtMs)
  const [collapsedRowIds, setCollapsedRowIds] = useState<Record<string, boolean>>({})
  const [expandedWorkSegmentIds, setExpandedWorkSegmentIds] = useState<Record<string, boolean>>({})
  const [actionDisclosures, setActionDisclosures] = useState<Record<string, BodyDisclosure>>({})
  const containerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const programmaticScrollFrameRef = useRef<number | null>(null)
  const foldScrollFrameRef = useRef<number | null>(null)
  const shouldStickToBottomRef = useRef(true)
  useEffect(
    () => () => {
      if (foldScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(foldScrollFrameRef.current)
      }
    },
    [],
  )
  const rows = useMemo<TimelineRow[]>(
    () => buildTimelineRows({ messages, previousMessageCount }),
    [messages, previousMessageCount],
  )
  const workProjections = useMemo(
    () => projectTimelineWork(rows, conversationRenderer.describeTool),
    [rows, conversationRenderer.describeTool],
  )

  const findRowStructureSignature = useMemo(
    () => rows.map((row) => `${row.id}:${getTimelineRowMessageIds(row).join(',')}`).join('|'),
    [rows],
  )

  const { activeFindMessageId, activeFindRowId, findQuery, revealFindMatch, setFindQuery } =
    useChatFindNavigation({
      containerRef,
      onLoadAroundMessage,
      previousMessageCount,
      programmaticScrollFrameRef,
      rowStructureSignature: findRowStructureSignature,
      rows,
      setCollapsedRowIds,
      shouldStickToBottomRef,
    })

  const {
    bottomAnchorKey,
    effectiveCollapsedRowIds,
    foldableRows,
    rowStructureSignature,
    streamingWorkSegmentId,
  } = useMemo(
    () =>
      buildChatTimelineState({
        rows,
        messages,
        isStreaming,
        collapsedRowIds,
        forcedExpandedRowId: activeFindRowId,
      }),
    [activeFindRowId, collapsedRowIds, isStreaming, messages, rows],
  )

  const {
    handleScroll,
    nearBottom,
    prepareForHistoryPrepend,
    scrollToBottom,
    stopFollowingBottom,
  } = useChatTimelineScroll({
    bottomAnchorKey,
    composerLayoutVersion,
    composerOverlayHeight,
    containerRef,
    contentRef,
    programmaticScrollFrameRef,
    rowCount: rows.length,
    rowStructureSignature,
    shouldStickToBottomRef,
  })

  useEffect(() => {
    setCollapsedRowIds((current) => {
      const next = reconcileCollapsedRowIds(foldableRows, current)

      const currentKeys = Object.keys(current)
      const nextKeys = Object.keys(next)
      if (
        currentKeys.length === nextKeys.length &&
        nextKeys.every((key) => current[key] === next[key])
      ) {
        return current
      }

      return next
    })
  }, [foldableRows])

  const handleFoldEverything = useCallback(() => {
    shouldStickToBottomRef.current = true
    setExpandedWorkSegmentIds({})
    setActionDisclosures({})
    setCollapsedRowIds(
      foldableRows.reduce<Record<string, boolean>>((nextCollapsedRowIds, row) => {
        nextCollapsedRowIds[row.id] = true
        return nextCollapsedRowIds
      }, {}),
    )
    if (foldScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(foldScrollFrameRef.current)
    }
    foldScrollFrameRef.current = window.requestAnimationFrame(() => {
      foldScrollFrameRef.current = null
      scrollToBottom()
    })
  }, [foldableRows, scrollToBottom])

  const handleToggleRowCollapse = useCallback(
    (rowId: string) => {
      stopFollowingBottom()
      setCollapsedRowIds((current) => ({
        ...current,
        [rowId]: !current[rowId],
      }))
    },
    [stopFollowingBottom],
  )

  const handleDisclosureChange = stopFollowingBottom

  const handleSetActionDisclosure = useCallback(
    (id: string, disclosure: BodyDisclosure) => {
      stopFollowingBottom()
      setActionDisclosures((current) => ({ ...current, [id]: disclosure }))
    },
    [stopFollowingBottom],
  )

  const handleToggleWorkSegmentExpansion = useCallback(
    (workspaceId: string) => {
      stopFollowingBottom()
      setExpandedWorkSegmentIds((current) => ({
        ...current,
        [workspaceId]: !(current[workspaceId] ?? density !== 'compact'),
      }))
    },
    [density, stopFollowingBottom],
  )

  const handleJumpToEarlierMessages = useCallback(() => {
    prepareForHistoryPrepend()
    onLoadEarlierMessages()
  }, [onLoadEarlierMessages, prepareForHistoryPrepend])

  const renderRow = useCallback(
    (row: TimelineRow) => (
      <div
        key={row.id}
        className="min-w-0"
        data-timeline-row-id={row.id}
        data-message-ids={getTimelineRowMessageIds(row).join(' ')}
      >
        <ChatTimelineRow
          conversationId={conversationId}
          row={row}
          collapsed={Boolean(effectiveCollapsedRowIds[row.id])}
          activeFindMessageId={activeFindMessageId}
          findQuery={findQuery}
          density={density}
          describeToolActivity={describeToolActivity}
          workObservedNowMs={workObservedNowMs}
          streamingWorkSegmentId={streamingWorkSegmentId}
          expandedWorkSegmentIds={expandedWorkSegmentIds}
          workProjections={workProjections}
          actionDisclosures={actionDisclosures}
          onSetActionDisclosure={handleSetActionDisclosure}
          onToggleRowCollapse={handleToggleRowCollapse}
          onDisclosureChange={handleDisclosureChange}
          onToggleWorkSegmentExpansion={handleToggleWorkSegmentExpansion}
          onJumpToEarlierMessages={handleJumpToEarlierMessages}
        />
      </div>
    ),
    [
      conversationId,
      density,
      describeToolActivity,
      workObservedNowMs,
      activeFindMessageId,
      effectiveCollapsedRowIds,
      expandedWorkSegmentIds,
      workProjections,
      actionDisclosures,
      handleSetActionDisclosure,
      findQuery,
      handleJumpToEarlierMessages,
      handleToggleRowCollapse,
      handleDisclosureChange,
      handleToggleWorkSegmentExpansion,
      streamingWorkSegmentId,
    ],
  )

  return (
    // An automatic grid row grows to transcript height instead of bounding the scroll owner.
    <div
      className={cn(
        'thread-chat relative grid-rows-[minmax(0,1fr)] h-full',
        WORKSPACE_RAIL_ROOT_CLASS,
      )}
    >
      <ChatFindBar
        conversationId={conversationId}
        onActiveMatchChange={revealFindMatch}
        onQueryChange={setFindQuery}
      />
      <div
        className={cn(
          'thread-timeline-viewport relative col-span-3 col-start-1 row-start-1 grid h-full min-w-0 overflow-visible',
          WORKSPACE_RAIL_GRID_CLASS,
        )}
      >
        <div
          ref={containerRef}
          className={cn(
            chatScrollableAreaClass,
            'thread-timeline-scroll-shell col-start-2 row-start-1 -ml-4 w-[calc(100%+1rem)] min-w-0',
          )}
          onScroll={handleScroll}
        >
          <div
            ref={contentRef}
            data-workspace-chat-content
            className="flex min-h-full w-full flex-col justify-end overflow-x-visible pt-0 pr-2 pb-4 pl-8"
            style={
              composerOverlayHeight > 0
                ? { paddingBottom: `calc(1rem + ${composerOverlayHeight}px)` }
                : undefined
            }
          >
            <div className="grid min-w-0 gap-3">{rows.map(renderRow)}</div>
            {conversationId ? (
              <InstalledConversationContent conversationId={conversationId} />
            ) : null}
            <div aria-hidden="true" className="h-px w-full" />
          </div>
        </div>
        <div className="pointer-events-none z-10 col-start-3 row-start-1 mb-4 flex w-7 flex-col items-center gap-1.5 self-end justify-self-center">
          <button
            type="button"
            className={cn(compactIconButtonClass, timelineQuickActionButtonClass)}
            onClick={handleFoldEverything}
            disabled={foldableRows.length === 0}
            aria-label="Fold all"
            data-tooltip="Fold all"
          >
            <ListCollapse size={13} strokeWidth={2} />
          </button>
          <button
            type="button"
            className={cn(compactIconButtonClass, timelineQuickActionButtonClass)}
            onClick={scrollToBottom}
            disabled={nearBottom}
            aria-label="Scroll to bottom"
            data-tooltip="Scroll to bottom"
          >
            <ArrowDownToLine size={13} strokeWidth={2} />
          </button>
        </div>
      </div>
      {isCompacting ? (
        <div
          className="pointer-events-none absolute right-4 bottom-4 left-4 z-[5] flex justify-center"
          style={
            composerOverlayHeight > 0
              ? { bottom: `calc(1rem + ${composerOverlayHeight}px)` }
              : undefined
          }
        >
          <div
            className={cn(
              'thread-compaction-pill inline-flex h-7 max-w-none shrink-0 items-center gap-1.5 rounded-full px-3 text-[color:var(--accent)]',
              appTypeSmallClass,
            )}
          >
            <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[color:var(--accent)] opacity-70" />
            <span className="truncate">Compacting session context…</span>
          </div>
        </div>
      ) : null}
    </div>
  )
}
