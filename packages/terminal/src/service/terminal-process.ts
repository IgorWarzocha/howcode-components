import type { TerminalOpenRequest } from '../contracts.js'
import { stopTerminalProcess } from './process-stop.js'
import {
  clampHistory,
  flushSession,
  nowIso,
  persistSession,
  reportTranscriptWriteFailure,
} from './session-history.js'
import type { TerminalSessionRecord } from './session-record.js'
import type { TerminalSessionStore } from './session-store.js'
import { resolveTerminalCommand, resolveTerminalEnv } from './terminal-command.helpers.js'
import { hasVisibleTerminalContent } from './terminal-visibility.js'
import type { PtyAdapter } from './types.js'

export function clearSessionBindings(record: TerminalSessionRecord) {
  for (const dispose of record.cleanup) {
    try {
      dispose()
    } catch (error) {
      console.warn('Failed to dispose a terminal process callback.', error)
    }
  }

  record.cleanup = []
}

export async function startProcess(
  store: TerminalSessionStore,
  adapter: PtyAdapter,
  record: TerminalSessionRecord,
  reason: 'started' | 'restarted',
) {
  clearSessionBindings(record)
  const request = {
    directoryId: record.snapshot.directoryId,
    conversationId: record.snapshot.conversationId,
    cwd: record.snapshot.cwd,
    cols: record.snapshot.cols,
    rows: record.snapshot.rows,
  } satisfies TerminalOpenRequest
  const command = resolveTerminalCommand(request)

  let processStarted = false
  try {
    const processHandle = await adapter.spawn({
      shell: command.shell,
      args: command.args,
      cwd: command.cwd ?? record.snapshot.cwd,
      cols: record.snapshot.cols,
      rows: record.snapshot.rows,
      env: resolveTerminalEnv(),
    })
    processStarted = true

    if (store.get(record.snapshot.sessionId) !== record) {
      await stopTerminalProcess(processHandle, record.forceKillOnClose)
      return
    }

    record.process = processHandle
    record.snapshot = {
      ...record.snapshot,
      status: 'running',
      pid: processHandle.pid,
      exitCode: null,
      exitSignal: null,
      updatedAt: nowIso(),
    }

    record.cleanup.push(
      processHandle.onData((data) => {
        record.snapshot = {
          ...record.snapshot,
          history: clampHistory(record.snapshot.history + data),
          hasVisibleContent:
            record.snapshot.hasVisibleContent ||
            (!record.suppressOutputVisibilityUntilInput && hasVisibleTerminalContent(data)),
          updatedAt: nowIso(),
        }
        persistSession(record)
        store.emit({
          type: 'output',
          sessionId: record.snapshot.sessionId,
          data,
          createdAt: nowIso(),
        })
      }),
    )

    record.cleanup.push(
      processHandle.onExit((event) => {
        record.process = null
        clearSessionBindings(record)
        record.snapshot = {
          ...record.snapshot,
          status: 'exited',
          pid: null,
          exitCode: event.exitCode,
          exitSignal: event.signal,
          updatedAt: nowIso(),
        }
        void flushSession(record).catch(reportTranscriptWriteFailure)
        store.emit({
          type: 'exited',
          sessionId: record.snapshot.sessionId,
          exitCode: event.exitCode,
          exitSignal: event.signal,
          createdAt: nowIso(),
        })
      }),
    )

    void flushSession(record).catch(reportTranscriptWriteFailure)
    store.emit({
      type: reason,
      sessionId: record.snapshot.sessionId,
      snapshot: record.snapshot,
      createdAt: nowIso(),
    })
  } catch (error) {
    if (store.get(record.snapshot.sessionId) !== record) {
      // A late spawn still belongs to scoped cleanup; failed termination is not success.
      if (processStarted) throw error
      return
    }

    record.process = null
    record.snapshot = {
      ...record.snapshot,
      status: 'error',
      pid: null,
      updatedAt: nowIso(),
    }
    void flushSession(record).catch(reportTranscriptWriteFailure)
    store.emit({
      type: 'error',
      sessionId: record.snapshot.sessionId,
      message: error instanceof Error ? error.message : 'Unable to open terminal.',
      createdAt: nowIso(),
    })
  }
}
