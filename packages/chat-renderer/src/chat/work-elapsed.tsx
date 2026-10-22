import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import { useEffect, useState } from 'react'

type WorkSpan =
  | { state: 'completed'; startedAtMs: number; finishedAtMs: number }
  | { state: 'running'; startedAtMs: number; lastFinishedAtMs: number | null }

function isValidTiming(timing: NonNullable<Message['workTiming']>) {
  return (
    Number.isFinite(timing.startedAtMs) &&
    timing.startedAtMs >= 0 &&
    (timing.finishedAtMs === undefined ||
      (Number.isFinite(timing.finishedAtMs) && timing.finishedAtMs >= timing.startedAtMs))
  )
}

function getWorkSpan(messages: Message[]): WorkSpan | null {
  let startedAtMs = Number.POSITIVE_INFINITY
  let finishedAtMs: number | null = null
  let unfinished = false
  for (const { workTiming } of messages) {
    if (!workTiming) continue
    if (!isValidTiming(workTiming)) return null
    startedAtMs = Math.min(startedAtMs, workTiming.startedAtMs)
    if (workTiming.finishedAtMs === undefined) {
      unfinished = true
      continue
    }
    finishedAtMs =
      finishedAtMs === null
        ? workTiming.finishedAtMs
        : Math.max(finishedAtMs, workTiming.finishedAtMs)
  }
  if (!Number.isFinite(startedAtMs)) return null
  if (unfinished) return { state: 'running', startedAtMs, lastFinishedAtMs: finishedAtMs }
  return finishedAtMs === null ? null : { state: 'completed', startedAtMs, finishedAtMs }
}

function formatElapsed(durationMs: number) {
  const seconds = Math.floor(durationMs / 1000)
  if (seconds === 0 && durationMs > 0) return '<1s'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  if (hours > 0) return `${hours}h ${minutes}m ${remainder}s`
  if (minutes > 0) return `${minutes}m ${remainder}s`
  return `${seconds}s`
}

function ElapsedValue({ durationMs }: { durationMs: number }) {
  return (
    <span className="thread-meta-text tabular-nums" title="Native activity span">
      {formatElapsed(durationMs)}
    </span>
  )
}

export function useWorkObservedTime(messages: Message[], hostObservedAtMs: number | undefined) {
  const unfinished = messages.some(
    ({ workTiming }) => workTiming !== undefined && workTiming.finishedAtMs === undefined,
  )
  const [clock, setClock] = useState<{ observation: number; now: number } | null>(null)
  useEffect(() => {
    if (!unfinished || hostObservedAtMs === undefined || !Number.isFinite(hostObservedAtMs)) return
    const anchor = performance.now()
    const interval = window.setInterval(
      () =>
        setClock({
          observation: hostObservedAtMs,
          now: hostObservedAtMs + performance.now() - anchor,
        }),
      1000,
    )
    return () => window.clearInterval(interval)
  }, [hostObservedAtMs, unfinished])
  // The timeline owns the anchor, so folding a parent turn cannot restart an old observation.
  return unfinished && clock?.observation === hostObservedAtMs ? clock?.now : hostObservedAtMs
}

export function WorkElapsed({
  messages,
  observedNowMs,
}: {
  messages: Message[]
  observedNowMs: number | undefined
}) {
  const span = getWorkSpan(messages)
  if (span?.state === 'completed') {
    return <ElapsedValue durationMs={span.finishedAtMs - span.startedAtMs} />
  }
  if (
    span &&
    observedNowMs !== undefined &&
    Number.isFinite(observedNowMs) &&
    observedNowMs >= span.startedAtMs
  ) {
    const end = Math.max(observedNowMs, span.lastFinishedAtMs ?? observedNowMs)
    return <ElapsedValue durationMs={end - span.startedAtMs} />
  }
  return (
    <span className="thread-meta-text" title="Timing unavailable">
      —
    </span>
  )
}
