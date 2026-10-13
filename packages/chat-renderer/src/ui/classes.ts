import { appTypeCodeClass, appTypeGroupTextClass } from '@howaboua/howcode-sdk/ui/typography-scale'

export const processLedgerClass =
  'grid min-w-0 max-w-full gap-1 border-l border-[color:var(--border)]/70 pl-3'

export const processLedgerRowClass =
  'min-h-8 min-w-0 max-w-full rounded-lg bg-transparent px-2 py-1.5 text-left transition-colors duration-150 ease-out hover:bg-[color:var(--surface-hover)] focus-visible:bg-[color:var(--surface-hover)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[color:var(--accent-border)]'

export const foldedTimelineRowClass = `${processLedgerRowClass} folded-timeline-row`

export const foldedUserTimelineRowClass = `${processLedgerRowClass} folded-timeline-row--user`

export const processLedgerRowExpandedClass =
  'mt-1 ml-2 grid min-w-0 max-w-[calc(100%_-_0.5rem)] gap-2 border-l border-[color:var(--border)]/70 py-1.5 pl-3'

export const processLedgerDetailBlockClass = `grid min-w-0 max-w-full gap-1 overflow-hidden border-l border-[color:var(--border)]/70 bg-[color:var(--folded-row-bg)] px-2 py-1.5 ${appTypeCodeClass} text-[color:var(--muted-2)]/82`

export const chatSessionSurfaceClass = 'thread-session-surface'

export const chatUserMessageClass = `thread-user-message ${chatSessionSurfaceClass}`

export const chatSessionStripClass = `grid min-w-0 gap-2 bg-[color:var(--folded-row-bg)] px-3 py-2.5 ${appTypeGroupTextClass} ${chatSessionSurfaceClass}`

export const chatSessionErrorStripClass = `grid min-w-0 gap-2 bg-[color:color-mix(in_srgb,var(--danger-bg)_50%,transparent)] px-3 py-2.5 text-[color:var(--danger)] ${chatSessionSurfaceClass}`

export const thinkingDisclosureClass = `overflow-visible bg-[color:var(--folded-row-bg)] ${chatSessionSurfaceClass}`

export const thinkingDisclosureTriggerClass = `px-2.5 py-2 hover:bg-[color:var(--folded-row-hover-bg)] ${chatSessionSurfaceClass}`

export const thinkingDisclosureBodyClass =
  '!border-0 border-l border-[color:var(--border)]/70 px-3 py-2.5'
