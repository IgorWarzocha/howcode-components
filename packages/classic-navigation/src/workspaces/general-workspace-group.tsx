import { IconButton } from '@howaboua/howcode-sdk/common/icon-button'
import { MoreHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'

export function GeneralWorkspaceGroup({
  collapsed,
  menuOpen,
  menuId,
  onCollapse,
  onToggleMenu,
  menu,
  children,
}: {
  collapsed: boolean
  menuOpen: boolean
  menuId: string
  onCollapse: (collapsed: boolean) => void
  onToggleMenu: () => void
  menu: ReactNode
  children: ReactNode
}) {
  return (
    <div className="relative">
      <details
        open={!collapsed}
        className="sidebar-navigation-group"
        onToggle={(event) => {
          const next = !event.currentTarget.open
          if (next !== collapsed) onCollapse(next)
        }}
      >
        <summary className="pr-8">General</summary>
        {children}
      </details>
      <div className="absolute right-1 top-1">
        <IconButton
          label="Workspace actions"
          icon={<MoreHorizontal size={14} />}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          onClick={onToggleMenu}
        />
      </div>
      <div className="absolute inset-x-0 top-9">{menu}</div>
    </div>
  )
}
