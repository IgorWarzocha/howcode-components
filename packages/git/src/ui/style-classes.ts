import {
  appToneMutedClass,
  appToneTextClass,
  appTypeGroupTextClass,
  appTypeSmallClass,
} from '@howaboua/howcode-sdk/ui/typography-scale'

export const diffPanelEmptyStateClass = `flex min-h-60 items-center justify-center px-5 text-center ${appTypeSmallClass} ${appToneMutedClass}`

export const diffPanelMainSurfaceClass =
  'flex h-full min-h-0 flex-col overflow-hidden bg-[color:var(--workspace)]'

export const diffPanelSplitSurfaceClass = `${diffPanelMainSurfaceClass} rounded-[20px] border-l border-[color:var(--border)]/70 xl:w-full`

export const diffRailClass =
  'flex h-full min-h-0 w-full flex-col bg-[color:var(--workspace)] text-[color:var(--text)]'

export const diffRailHeaderClass =
  'flex h-9 shrink-0 items-center gap-2 px-2.5 text-[color:var(--muted)]'

export const diffRailSearchClass = `flex min-h-8 shrink-0 items-center gap-2 rounded-lg bg-[color:var(--surface-hover)] px-2.5 transition-colors focus-within:bg-[color:var(--folded-row-hover-bg)] ${appTypeGroupTextClass} ${appToneMutedClass}`

export const diffRailTreeWrapperClass =
  'flex min-h-0 flex-1 flex-col gap-2 bg-[color:var(--workspace)] px-2.5 pt-1.5 pb-0'

export const diffFileHeaderClass =
  'flex min-h-9 w-full items-center bg-transparent text-[color:var(--text)] transition-colors hover:bg-[color:var(--surface-hover)]'

export const diffFileHeaderButtonClass =
  'flex min-h-9 min-w-0 flex-1 items-center justify-between gap-3 bg-transparent px-3 py-1.5 text-left disabled:cursor-default'

export const diffFileShellClass =
  'overflow-hidden rounded-md border border-[color:var(--border)]/55 bg-[color:var(--workspace)]'

export const diffCommentAnnotationClass = 'ml-3 mr-0 mb-1.5 grid gap-1.5 py-1 pl-2.5 pr-0'

export const diffCommentTextareaClass = `min-h-12 w-full resize-y rounded-md border border-[color:var(--border)]/70 bg-transparent px-2 py-1.5 outline-none placeholder:text-[color:var(--muted)] focus:border-[color:var(--border-strong)] focus:bg-[color:var(--surface-hover)] ${appTypeSmallClass} ${appToneTextClass}`

export const diffCommentSaveButtonClass =
  'inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--green)] transition-colors hover:bg-[color:var(--surface-hover)] hover:text-[color:var(--text)] disabled:cursor-not-allowed disabled:opacity-40'

export const diffImagePreviewClass =
  'grid gap-3 border-t border-[color:var(--border)]/55 bg-[color:var(--workspace)] p-3 md:grid-cols-2'

export const diffImagePreviewPanelClass =
  'grid min-w-0 gap-2 rounded-md bg-[color:var(--folded-row-bg)] p-2'

export const diffImagePreviewFrameClass =
  'flex min-h-40 items-center justify-center overflow-hidden rounded-md bg-[color:var(--workspace)]'
