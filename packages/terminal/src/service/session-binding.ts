import type { TerminalOpenRequest } from '../contracts.js'
import {
  getTranscriptPath,
  moveSessionTranscript,
  nowIso,
  reportTranscriptWriteFailure,
} from './session-history.js'
import type { TerminalSessionRecord } from './session-record.js'
import type { TerminalSessionStore } from './session-store.js'

export function findUnboundWorkspaceShellTerminal(
  store: TerminalSessionStore,
  request: TerminalOpenRequest,
) {
  if (!request.conversationId) return null
  const cwd = request.cwd ?? request.directoryId
  return (
    store
      .list()
      .find(
        (record) =>
          record.snapshot.directoryId === request.directoryId &&
          record.snapshot.conversationId === null &&
          record.snapshot.cwd === cwd,
      ) ?? null
  )
}

export async function bindWorkspaceTerminalToSession(input: {
  store: TerminalSessionStore
  record: TerminalSessionRecord
  request: TerminalOpenRequest
  sessionId: string
  dataDirectory: string
}) {
  const previousSessionId = input.record.snapshot.sessionId
  const nextTranscriptPath = getTranscriptPath(input.dataDirectory, input.sessionId)

  await moveSessionTranscript(input.record, nextTranscriptPath).catch(reportTranscriptWriteFailure)
  input.store.delete(previousSessionId)
  input.record.snapshot = {
    ...input.record.snapshot,
    sessionId: input.sessionId,
    conversationId: input.request.conversationId ?? null,
    cols: input.request.cols,
    rows: input.request.rows,
    updatedAt: nowIso(),
  }
  input.store.set(input.sessionId, input.record)
  input.record.process?.resize(input.request.cols, input.request.rows)
  input.store.emit({
    type: 'updated',
    sessionId: input.sessionId,
    snapshot: input.record.snapshot,
    createdAt: nowIso(),
  })
  return input.record.snapshot
}
