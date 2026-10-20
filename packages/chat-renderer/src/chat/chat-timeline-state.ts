import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import {
  getFoldableRows,
  getMessageRenderSignature,
  getRowStructureSignature,
  getStreamingWorkSegmentId,
} from './chat-timeline-signatures.js'
import { reconcileCollapsedRowIds } from './reconcileCollapsedRowIds.js'
import type { TimelineRow } from './timeline-row.js'

export function buildChatTimelineState({
  rows,
  messages,
  isStreaming,
  collapsedRowIds,
  forcedExpandedRowId,
}: {
  rows: TimelineRow[]
  messages: Message[]
  isStreaming: boolean
  collapsedRowIds: Record<string, boolean>
  forcedExpandedRowId?: string | null | undefined
}) {
  const bottomAnchorKey = `${getMessageRenderSignature(messages[messages.length - 1])}:${isStreaming ? 'streaming' : 'idle'}`
  const streamingWorkSegmentId = getStreamingWorkSegmentId(rows, messages, isStreaming)
  const foldableRows = getFoldableRows(rows)
  const effectiveCollapsedRowIds = reconcileCollapsedRowIds(foldableRows, collapsedRowIds, {
    forcedExpandedRowId: forcedExpandedRowId ?? null,
  })
  const rowStructureSignature = getRowStructureSignature(rows, effectiveCollapsedRowIds)
  return {
    bottomAnchorKey,
    effectiveCollapsedRowIds,
    foldableRows,
    rowStructureSignature,
    streamingWorkSegmentId,
  }
}
