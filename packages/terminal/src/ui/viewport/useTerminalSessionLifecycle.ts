import type { MutableRefObject } from 'react'
import { useEffect } from 'react'
import type { TerminalEvent, TerminalSessionSnapshot } from '../../contracts.js'
import type { TerminalClient } from '../desktop-terminal.js'
import { useTerminalRendererHost } from '../renderer-host.js'
import {
  bufferPendingTerminalEvent,
  type PendingTerminalEvents,
  takePendingTerminalEvents,
} from './terminal-pending-events.js'
import {
  createTerminalSessionOwnership,
  getTerminalViewportIdentity,
  type TerminalSessionRelease,
} from './terminal-session-ownership.js'
import { getTerminalCleanupAction } from './terminal-session-policy.js'
import {
  clearTerminal,
  MIN_INITIAL_TERMINAL_COLS,
  MIN_INITIAL_TERMINAL_ROWS,
  writeSystemMessage,
} from './terminalViewportUtils.js'

type TerminalSize = { cols: number; rows: number }

const terminalSessionOwnership = createTerminalSessionOwnership()

type TerminalSessionLifecycleInput = {
  appendTerminalHistory: (chunk: string) => void
  focusTerminal: () => void
  getCurrentSize: () => TerminalSize
  handleTerminalResize: (cols: number, rows: number) => void
  lastSentSizeRef: MutableRefObject<{ sessionId: string; cols: number; rows: number } | null>
  directoryId: string
  resetTerminal: (history?: string) => void
  scheduleTerminalResizeSettlingPasses: () => void
  scheduleXtermBottomAlign: () => void
  sessionIdRef: MutableRefObject<string | null>
  terminalHistoryRef: MutableRefObject<string>
  terminalReadyRevision: number
  terminalConversationId: string | null
  writeToTerminal: (data: string | Uint8Array) => void
}

function releaseTerminalSession(client: TerminalClient, release: TerminalSessionRelease) {
  switch (release.action.kind) {
    case 'preserve':
      return
    case 'close':
      void client.closeDesktopTerminal({
        sessionId: release.sessionId,
        deleteHistory: release.action.deleteHistory,
      })
      return
    default:
      return
  }
}

function releaseTerminalSessions(client: TerminalClient, releases: TerminalSessionRelease[]) {
  for (const release of releases) releaseTerminalSession(client, release)
}

function rememberOpenedSession(input: {
  lastSentSizeRef: MutableRefObject<{ sessionId: string; cols: number; rows: number } | null>
  sessionIdRef: MutableRefObject<string | null>
  snapshot: TerminalSessionSnapshot
}) {
  input.sessionIdRef.current = input.snapshot.sessionId
  input.lastSentSizeRef.current = {
    sessionId: input.snapshot.sessionId,
    cols: input.snapshot.cols,
    rows: input.snapshot.rows,
  }
}

function activateOpenedSession(input: {
  lifecycle: TerminalSessionLifecycleInput
  replayBufferedEvents: (sessionId: string) => void
  snapshot: TerminalSessionSnapshot
}) {
  rememberOpenedSession({
    lastSentSizeRef: input.lifecycle.lastSentSizeRef,
    sessionIdRef: input.lifecycle.sessionIdRef,
    snapshot: input.snapshot,
  })
  input.lifecycle.resetTerminal(input.snapshot.history)
  if (input.snapshot.status === 'exited') {
    writeSystemMessage(
      (message) => input.lifecycle.writeToTerminal(message),
      `Process exited${input.snapshot.exitCode === null ? '' : ` (${input.snapshot.exitCode})`}.`,
    )
  }
  input.replayBufferedEvents(input.snapshot.sessionId)
  input.lifecycle.focusTerminal()

  const resizedSize = input.lifecycle.getCurrentSize()
  if (resizedSize.cols !== input.snapshot.cols || resizedSize.rows !== input.snapshot.rows) {
    input.lifecycle.handleTerminalResize(resizedSize.cols, resizedSize.rows)
  }
  input.lifecycle.scheduleTerminalResizeSettlingPasses()
}

export function useTerminalSessionLifecycle(input: TerminalSessionLifecycleInput) {
  const { client } = useTerminalRendererHost()
  const { openDesktopTerminal, subscribeDesktopTerminal } = client
  useEffect(() => {
    if (input.terminalReadyRevision === 0) return

    let cancelled = false
    let acceptPendingEvents = true
    const pendingEvents: PendingTerminalEvents = new Map()
    input.sessionIdRef.current = null
    input.lastSentSizeRef.current = null
    input.terminalHistoryRef.current = ''
    input.resetTerminal()
    const viewportIdentity = getTerminalViewportIdentity({
      directoryId: input.directoryId,
      conversationId: input.terminalConversationId,
    })
    const releaseReadyTerminalSessions = () => {
      queueMicrotask(() => {
        releaseTerminalSessions(
          client,
          terminalSessionOwnership.takeReadyReleases(viewportIdentity),
        )
      })
    }
    const viewport = terminalSessionOwnership.begin(viewportIdentity)

    const applyEvent = (event: TerminalEvent) => {
      switch (event.type) {
        case 'output':
          input.appendTerminalHistory(event.data)
          break
        case 'error':
          input.appendTerminalHistory(`\r\n[terminal] ${event.message}\r\n`)
          break
        case 'exited':
          input.appendTerminalHistory(
            `\r\n[terminal] Process exited${event.exitCode === null ? '' : ` (${event.exitCode})`}.\r\n`,
          )
          break
        case 'cleared':
          input.terminalHistoryRef.current = ''
          clearTerminal((message) => input.writeToTerminal(message))
          input.scheduleXtermBottomAlign()
          break
        case 'started':
        case 'restarted':
          input.resetTerminal(event.snapshot.history)
          break
        default:
          break
      }
    }

    const replayBufferedEvents = (sessionId: string) => {
      for (const event of takePendingTerminalEvents(pendingEvents, sessionId)) applyEvent(event)
    }

    const unsubscribe = subscribeDesktopTerminal((event: TerminalEvent) => {
      const sessionId = input.sessionIdRef.current
      if (!sessionId) {
        if (acceptPendingEvents) bufferPendingTerminalEvent(pendingEvents, event)
        return
      }
      if (event.sessionId === sessionId) applyEvent(event)
    })

    const openSession = async () => {
      const initialSize = input.getCurrentSize()
      const size = {
        cols: Math.max(initialSize.cols, MIN_INITIAL_TERMINAL_COLS),
        rows: Math.max(initialSize.rows, MIN_INITIAL_TERMINAL_ROWS),
      }
      const snapshot = await openDesktopTerminal({
        directoryId: input.directoryId,
        conversationId: input.terminalConversationId,
        cols: size.cols,
        rows: size.rows,
      })
      if (!snapshot) {
        terminalSessionOwnership.failed(viewport)
        releaseReadyTerminalSessions()
        return
      }

      const adopted = terminalSessionOwnership.opened(viewport, {
        sessionId: snapshot.sessionId,
        action: getTerminalCleanupAction(snapshot.history),
      })
      releaseReadyTerminalSessions()
      if (!adopted) return

      acceptPendingEvents = false
      activateOpenedSession({
        lifecycle: input,
        replayBufferedEvents,
        snapshot,
      })
    }

    void openSession().catch((error) => {
      terminalSessionOwnership.failed(viewport)
      releaseReadyTerminalSessions()
      acceptPendingEvents = false
      pendingEvents.clear()
      if (cancelled) return
      writeSystemMessage(
        (message) => input.writeToTerminal(message),
        error instanceof Error ? error.message : 'Unable to open terminal.',
      )
    })

    return () => {
      cancelled = true
      input.sessionIdRef.current = null
      pendingEvents.clear()
      input.lastSentSizeRef.current = null
      unsubscribe()
      terminalSessionOwnership.leave(
        viewport,
        getTerminalCleanupAction(input.terminalHistoryRef.current),
      )
      releaseReadyTerminalSessions()
    }
  }, [input, client, openDesktopTerminal, subscribeDesktopTerminal])
}
