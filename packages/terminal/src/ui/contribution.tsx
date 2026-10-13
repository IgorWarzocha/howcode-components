import { toolbarButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { workspaceFooterTextClass } from '@howaboua/howcode-sdk/ui/footer-primitives'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { Terminal } from 'lucide-react'
import { useTerminalRendererHost } from './renderer-host.js'

export function TerminalComposerControl({
  visible,
  onToggle,
}: {
  visible: boolean
  onToggle: () => void
}) {
  const { enabled } = useTerminalRendererHost()
  if (!enabled) return null
  return (
    <button
      type="button"
      data-tooltip="Terminal"
      onClick={onToggle}
      className={cn(
        toolbarButtonClass,
        workspaceFooterTextClass,
        'composer-terminal-control',
        visible && 'bg-[color:var(--surface-hover)] text-[color:var(--text)]',
      )}
    >
      <Terminal size={14} />
      <span>Terminal</span>
    </button>
  )
}
