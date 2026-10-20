export const chatDisclosureRowClass =
  'min-h-8 min-w-0 max-w-full rounded-lg bg-transparent px-2 py-1.5 text-left transition-colors duration-150 ease-out hover:bg-[color:var(--surface-hover)] focus-visible:bg-[color:var(--surface-hover)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[color:var(--accent-border)]'

export const foldedTimelineRowClass = `${chatDisclosureRowClass} folded-timeline-row`

export const foldedUserTimelineRowClass = `${chatDisclosureRowClass} folded-timeline-row--user`

export const chatSessionSurfaceClass = 'thread-session-surface'

export const chatUserMessageClass = `thread-user-message ${chatSessionSurfaceClass}`

export const chatSessionStripClass = `grid min-w-0 gap-2 bg-[color:var(--folded-row-bg)] px-3 py-2.5 thread-body-text ${chatSessionSurfaceClass}`

export const chatSessionErrorStripClass = `grid min-w-0 gap-2 bg-[color:color-mix(in_srgb,var(--danger-bg)_50%,transparent)] px-3 py-2.5 thread-body-text text-[color:var(--danger)] ${chatSessionSurfaceClass}`

export const thinkingDisclosureClass = `overflow-visible bg-[color:var(--folded-row-bg)] ${chatSessionSurfaceClass}`

export const thinkingDisclosureTriggerClass = `px-2.5 py-2 hover:bg-[color:var(--folded-row-hover-bg)] ${chatSessionSurfaceClass}`

export const thinkingDisclosureBodyClass = '!border-0 px-3 py-2.5'
