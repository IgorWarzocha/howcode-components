import { cn } from '@howaboua/howcode-sdk/utils/cn'
import type { ShellTerminalPanelProps } from './shell-terminal-panel.js'
import { TerminalPanel } from './terminal-panel.js'

export function TerminalDrawerLayer({
  drawerPresent,
  drawerVisible,
  compactMode,
  ...panel
}: ShellTerminalPanelProps & {
  drawerPresent: boolean
  drawerVisible: boolean
  compactMode: boolean
}) {
  if (!drawerPresent) return null
  return (
    <div
      className={cn(
        'pointer-events-none absolute top-0 right-0 bottom-0 z-20 max-w-full overflow-hidden',
        compactMode ? 'w-full' : 'w-[min(28rem,calc(100%_-_2.5rem))]',
      )}
    >
      <div
        data-open={drawerVisible ? 'true' : 'false'}
        className={`motion-terminal-drawer absolute inset-0 min-h-0 min-w-0 ${drawerVisible ? 'pointer-events-auto' : 'pointer-events-none'}`}
      >
        <TerminalPanel {...panel} />
      </div>
    </div>
  )
}
