import { compactIconButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { PanelRightClose } from 'lucide-react'

const terminalDrawerFooterClass =
  'flex h-[3.75rem] shrink-0 items-start justify-end gap-3 bg-[color:var(--workspace)] px-3 pt-1.5'

import { ShellTerminalViewport } from './viewport/index.js'

export type ShellTerminalPanelProps = {
  directoryId: string
  conversationId: string | null
  onClose: () => void
  hoverToFocus?: boolean
  hoverToBlur?: boolean
}

export function ShellTerminalPanel({
  directoryId,
  conversationId,
  onClose,
  hoverToFocus = true,
  hoverToBlur = false,
}: ShellTerminalPanelProps) {
  return (
    <section
      aria-label="Terminal drawer"
      className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-[color:var(--workspace)]"
      data-feature-id="feature:terminal.panel"
      data-feature-status="partial"
    >
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden bg-[color:var(--sidebar)]">
        <ShellTerminalViewport
          directoryId={directoryId}
          conversationId={conversationId}
          backgroundCssVar="--sidebar"
          hoverToFocus={hoverToFocus}
          hoverToBlur={hoverToBlur}
          className="terminal-viewport--flush !min-h-0 rounded-none bg-[color:var(--sidebar)]"
        />
      </div>
      <div className={terminalDrawerFooterClass}>
        <button
          type="button"
          className={cn(
            compactIconButtonClass,
            'h-7 w-7 rounded-md [&>svg]:h-[14px] [&>svg]:w-[14px]',
          )}
          aria-label="Hide terminal"
          onClick={onClose}
          data-tooltip="Hide terminal"
          data-tooltip-placement="left"
        >
          <PanelRightClose />
        </button>
      </div>
    </section>
  )
}
