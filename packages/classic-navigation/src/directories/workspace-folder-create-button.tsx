import { IconButton } from '@howaboua/howcode-sdk/common/icon-button'
import { useDismissibleLayer } from '@howaboua/howcode-sdk/hooks/useDismissibleLayer'
import type {
  SidebarActionInvoker,
  SidebarSettings,
  SidebarSettingsTarget,
} from '@howaboua/howcode-sdk/sidebar-worktrees'
import { FolderPlus } from 'lucide-react'
import { useRef } from 'react'
import { SidebarDirectoriesCreatePopover } from './sidebar-directories-create-popover.js'
import { useSidebarDirectoryCreation } from './useSidebarDirectoryCreation.js'

export function WorkspaceFolderCreateButton(props: {
  appSettings: SidebarSettings
  onAction: SidebarActionInvoker
  onOpenSettingsPanel: (target?: SidebarSettingsTarget) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDialogElement>(null)
  const creation = useSidebarDirectoryCreation(props)
  const close = () => {
    creation.setCreateOpen(false)
    creation.setCreateErrorMessage(null)
  }
  useDismissibleLayer({
    open: creation.createOpen,
    onDismiss: close,
    refs: [rootRef, panelRef],
  })
  return (
    <div ref={rootRef}>
      <IconButton
        label="Add folder workspace"
        tooltipPlacement="right"
        icon={<FolderPlus size={15} />}
        onClick={() => creation.setCreateOpen(!creation.createOpen)}
      />
      <SidebarDirectoriesCreatePopover
        variant="project-work"
        menuId="workspace-folder-create"
        open={creation.createOpen}
        draft={creation.directoryNameDraft}
        defaultLocation={props.appSettings.preferredDirectoryLocation}
        busy={creation.createBusy}
        errorMessage={creation.createErrorMessage}
        panelRef={panelRef}
        onChangeDraft={creation.setDirectoryNameDraft}
        onCreate={(options) => void creation.handleCreateDirectory(options)}
        onAddFolder={(path) => void creation.handleAddFolderDirectory(path)}
        onClose={close}
      />
    </div>
  )
}
