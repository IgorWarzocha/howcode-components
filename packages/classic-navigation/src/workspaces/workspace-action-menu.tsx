import { PopoverPanel } from '@howaboua/howcode-sdk/common/popover'
import type { NavigationProps } from '@howaboua/howcode-sdk/navigation'
import { DEFAULT_WORKSPACE_ID } from '@howaboua/howcode-sdk/navigation'
import type { PluginConversation } from '@howaboua/howcode-sdk/plugins'
import { Edit2, Save } from 'lucide-react'

export function WorkspaceActionMenu({
  id,
  open,
  workspaceId,
  canSaveLayout,
  onSaveLayout,
  onRename,
  onClose,
  onOpenConversation,
  renderWorkspaceActions,
}: {
  id: string
  open: boolean
  workspaceId: string
  canSaveLayout: boolean
  onSaveLayout: () => void
  onRename: () => void
  onClose: () => void
  onOpenConversation: (conversation: PluginConversation) => void
  renderWorkspaceActions: NavigationProps['renderWorkspaceActions']
}) {
  if (!open) return null
  return (
    <PopoverPanel
      id={id}
      role="menu"
      aria-label="Workspace actions"
      className="sidebar-popover-panel sidebar-project-action-menu"
    >
      <div className="sidebar-project-menu-list">
        <button
          className="sidebar-project-menu-item disabled:opacity-50"
          disabled={!canSaveLayout}
          onClick={() => {
            onSaveLayout()
            onClose()
          }}
          role="menuitem"
          type="button"
          title={canSaveLayout ? undefined : 'Open a chat in this workspace first.'}
        >
          <span className="sidebar-project-menu-item__icon">
            <Save size={14} />
          </span>
          <span className="truncate text-left">Save as workspace default</span>
        </button>
        {workspaceId === DEFAULT_WORKSPACE_ID ? null : (
          <button
            className="sidebar-project-menu-item"
            onClick={onRename}
            role="menuitem"
            type="button"
          >
            <span className="sidebar-project-menu-item__icon">
              <Edit2 size={14} />
            </span>
            <span className="truncate text-left">Rename</span>
          </button>
        )}
        {renderWorkspaceActions({ workspaceId, onClose, onOpenConversation })}
      </div>
    </PopoverPanel>
  )
}
