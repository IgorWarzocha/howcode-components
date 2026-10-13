import {
  appToneMutedClass,
  appToneSubtleClass,
  appToneTextClass,
  appTypeControlClass,
  appTypeGroupTextClass,
  appTypeSectionTitleClass,
  appTypeSmallClass,
  appTypeTinyClass,
  appTypeViewTitleClass,
} from './typography-scale.js'

import './controls.css'

export const quietEmptyStateClass = `rounded-lg bg-[color:var(--folded-row-bg)] px-3 py-2.5 ${appTypeSmallClass} ${appToneMutedClass}`

export const iconButtonClass =
  'inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent bg-transparent text-[color:var(--muted)] transition-colors duration-150 ease-out hover:bg-[color:var(--surface-hover)] hover:text-[color:var(--text)]'

export const panelChromeClass =
  'rounded-[20px] border border-[color:var(--border)] bg-[color:var(--panel)] shadow-[var(--shadow)] backdrop-blur-[18px]'

export const popoverPanelClass =
  'border-[color:var(--border-strong)] bg-[color:var(--panel)] shadow-[var(--shadow)]'

export const confirmPopoverClass =
  'motion-popover pointer-events-auto absolute top-[calc(100%+0.25rem)] right-0 z-50 flex gap-0.5 rounded-lg border-0 bg-[color:var(--panel)] p-1 shadow-[var(--shadow)]'

export const compactIconButtonClass =
  'inline-flex h-6 w-6 items-center justify-center rounded-md text-[color:var(--muted)] transition-colors duration-150 ease-out hover:bg-[color:var(--surface-hover)] hover:text-[color:var(--text)]'

export const toolbarButtonClass = `inline-flex min-h-7 items-center gap-1.5 rounded-lg border border-transparent px-1.5 ${appTypeControlClass} ${appToneMutedClass} transition-colors duration-150 ease-out hover:bg-[color:var(--surface-hover)] hover:text-[color:var(--text)]`

export const composerTextActionButtonClass = `hc-type-small inline-flex h-7 items-center justify-center gap-1.5 rounded-md border border-[color:var(--border)] bg-[color:var(--panel-2)] px-3 font-medium ${appToneTextClass} transition-colors duration-150 ease-out hover:border-[color:var(--accent-border)] hover:bg-[color:var(--accent-bg-subtle)] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-[color:var(--panel)] disabled:text-[color:var(--muted-2)]`

export const composerPanelClass =
  'grid gap-0 overflow-visible rounded-[20px] border border-[color:color-mix(in_srgb,var(--accent-border)_52%,transparent)] bg-[color:var(--panel)] shadow-none'

export const composerInlineConfirmButtonClass =
  'hc-type-small motion-popover pointer-events-auto absolute right-[calc(1.75rem+0.375rem)] bottom-0 z-40 inline-flex h-7 items-center rounded-lg border-0 bg-[color:var(--panel)] px-2 text-left whitespace-nowrap text-[color:var(--muted)] shadow-none transition-colors hover:bg-[color:var(--panel-2)] focus-visible:bg-[color:var(--panel-2)] focus-visible:outline-none'

export const composerPopoverInputClass = `hc-type-small h-8 min-w-0 rounded-md border-0 bg-[color:var(--surface-hover)] px-2.5 ${appTypeControlClass} ${appToneTextClass} outline-none placeholder:text-[color:var(--muted)] focus:bg-[color:var(--surface-hover)]`

// Composer-local overlay ladder. Context previews stay above adjacent popovers.

export const composerPopoverBottomRowLayerClass = 'z-[140]'

export const composerPopoverInputLayerClass = 'z-[120]'

export const composerPopoverExtensionLayerClass = 'z-[100]'

export const composerPopoverPanelClass =
  'pointer-events-auto scroll-py-1.5 rounded-xl border-0 bg-[color:var(--panel)] p-1.5 shadow-[var(--shadow)]'

export const composerPopoverOptionClass = `grid w-full grid-cols-[16px_minmax(0,1fr)] items-center gap-2 rounded-md px-2.5 text-left ${appTypeControlClass} ${appToneMutedClass} transition-colors duration-150 ease-out hover:bg-[color:var(--surface-hover)] focus-visible:bg-[color:var(--surface-hover)] focus-visible:outline-none`

export const composerPopoverOptionSelectedClass =
  'bg-[color:var(--surface-hover)] text-[color:var(--text)]'

export const composerPopoverSectionLabelClass = `px-2 pt-1 ${appTypeTinyClass} uppercase tracking-[0.08em] ${appToneMutedClass}`

export const viewShellClass = 'mx-auto grid h-full w-full content-start gap-4 px-2 pt-6 pb-6'

export const viewTitleClass = `m-0 ${appTypeViewTitleClass} ${appToneTextClass}`

export const viewSubtitleClass = `m-0 ${appTypeGroupTextClass} ${appToneMutedClass}`

export const sectionHeadingClass = `inline-flex items-center gap-1.5 text-left ${appTypeSectionTitleClass} ${appToneTextClass}`

export const disclosureButtonClass = sectionHeadingClass

const quietMetaRowBaseClass =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center bg-transparent text-left transition-colors duration-150 ease-out hover:bg-[color:var(--surface-hover)]'

export const quietMetaRowClass = `${quietMetaRowBaseClass} min-h-8 gap-1.5 rounded-lg px-2 py-1.5`

export const quietMetaRowDenseClass = `${quietMetaRowBaseClass} min-h-7 gap-1 rounded-md px-1.5 py-0.5`

export const quietMetaRowSelectedClass = 'bg-[color:var(--folded-row-bg)]'

export const inlineEmptyNoteClass = `px-2 py-1.5 ${appTypeSmallClass} ${appToneSubtleClass}`

export const iconActionButtonDisabledClass =
  'disabled:cursor-not-allowed disabled:bg-transparent disabled:text-[color:var(--muted)] disabled:opacity-40'

export const compactMetaRowActionsClass = 'flex items-center gap-0.5'

export const viewCloseButtonClass =
  'inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--muted)] opacity-75 transition-colors duration-150 ease-out hover:bg-[color:var(--surface-hover)] hover:text-[color:var(--text)] hover:opacity-100'
