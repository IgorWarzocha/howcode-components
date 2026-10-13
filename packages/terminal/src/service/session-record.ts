import type * as FiberHandle from 'effect/FiberHandle'
import type * as Scope from 'effect/Scope'
import type { TerminalSessionSnapshot } from '../contracts.js'
import type { TranscriptWriter } from './session-history.js'
import type { PtyProcess } from './types.js'

export type TerminalSessionRecord = {
  scope: Scope.Closeable
  snapshot: TerminalSessionSnapshot
  process: PtyProcess | null
  restart: FiberHandle.FiberHandle<void, never>
  transcriptPath: string
  inputBuffer: string
  suppressOutputVisibilityUntilInput: boolean
  transcriptWriter: TranscriptWriter
  cleanup: Array<() => void>
  deleteHistoryOnClose: boolean
  forceKillOnClose: boolean
}
