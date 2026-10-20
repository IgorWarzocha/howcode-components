import type { TimelineRow } from './timeline-row.js'

type FoldableRow = Extract<TimelineRow, { kind: 'turn' | 'summary' }>

type ReconcileCollapsedRowIdsOptions = {
  forcedExpandedRowId?: string | null
}

export function reconcileCollapsedRowIds(
  foldableRows: FoldableRow[],
  current: Record<string, boolean>,
  options?: ReconcileCollapsedRowIdsOptions | undefined,
) {
  const next: Record<string, boolean> = {}
  const forcedExpandedRowId = options?.forcedExpandedRowId ?? null

  for (const row of foldableRows) {
    if (row.id === forcedExpandedRowId) {
      next[row.id] = false
      continue
    }

    if (Object.hasOwn(current, row.id)) {
      next[row.id] = current[row.id] as boolean
      continue
    }

    next[row.id] = row.kind === 'summary'
  }

  return next
}
