import { NavButton } from '@howaboua/howcode-sdk/common/nav-button'
import { Tooltip } from '@howaboua/howcode-sdk/common/tooltip'
import { useAnimatedPresence } from '@howaboua/howcode-sdk/hooks/useAnimatedPresence'
import { useDismissibleLayer } from '@howaboua/howcode-sdk/hooks/useDismissibleLayer'
import type { NavigationProps } from '@howaboua/howcode-sdk/navigation'
import { iconButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { Inbox, MessageSquare, PanelLeftClose, PanelsTopLeft, Settings } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { WorkspaceFolderCreateButton } from './directories/workspace-folder-create-button.js'
import { DirectoryWorkSection } from './directory-work/directory-work-section.js'
import { SidebarInboxSection } from './inbox/sidebar-inbox-section.js'
import { useSidebarTools } from './sidebar-context.js'
import { SidebarChatSkeleton, SidebarInboxSkeleton } from './sidebar-skeletons.js'
import { WorkspaceNavigationSection } from './workspaces/workspace-navigation-section.js'

function NavigationContent(props: NavigationProps) {
  if (props.activeView === 'inbox') {
    if (props.inboxLoading && props.inboxChats.length === 0) return <SidebarInboxSkeleton />
    return (
      <SidebarInboxSection
        host={props.host}
        appLaunchedAtMs={props.appLaunchedAtMs}
        terminalRunningConversationIds={props.terminalRunningConversationIds}
        chats={props.inboxChats}
        selectedConversationId={props.selectedInboxConversationId}
        onAction={props.onAction}
        onDismissChat={props.onDismissInboxChat}
        onSelectChat={props.onSelectInboxChat}
      />
    )
  }
  if (props.activeView === 'skills')
    return <DirectoryWorkSection {...props.directoryTools} directoryTargetMode />
  if (props.workspaceNavigationLoading && !props.workspaceNavigationState)
    return <SidebarChatSkeleton />
  return (
    <WorkspaceNavigationSection
      host={props.host}
      chatState={props.workspaceNavigationState}
      selectedWorkspaceId={props.selectedWorkspaceId}
      selectedChatId={props.selectedChatId}
      onAction={props.onAction}
      onCreateWorkspace={props.onCreateWorkspace}
      onSelectWorkspace={props.onSelectWorkspace}
      onNewChat={props.onNewChat}
      onChatOpen={props.onChatOpen}
      folderCreation={<WorkspaceFolderCreateButton {...props.directoryTools} />}
      renderDirectoryTools={(directoryId) => (
        <li>
          <details className="mt-2">
            <summary className="sidebar-project-work-project-kicker cursor-pointer">
              Git and worktrees
            </summary>
            <DirectoryWorkSection
              {...props.directoryTools}
              key={directoryId}
              embedded
              directories={props.directoryTools.directories.filter(
                (directory) =>
                  directory.id === directoryId ||
                  directory.worktree?.rootDirectoryId === directoryId,
              )}
              initialVisibleDirectoryIds={[directoryId]}
              selectedDirectoryId={directoryId}
            />
          </details>
        </li>
      )}
      renderWorkspaceSidebar={props.renderWorkspaceSidebar}
      renderWorkspaceActions={props.renderWorkspaceActions}
      layoutActions={props.layoutActions}
    />
  )
}

function SidebarShell(props: NavigationProps) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsButtonRef = useRef<HTMLButtonElement>(null)
  const settingsMenuRef = useRef<HTMLDivElement>(null)
  const settingsMenuId = 'sidebar-settings-menu'
  const settingsMenuPresent = useAnimatedPresence(settingsOpen)
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  useDismissibleLayer({
    open: settingsOpen,
    onDismiss: closeSettings,
    refs: [settingsButtonRef, settingsMenuRef],
  })
  return (
    <aside
      aria-label="Workspace sidebar"
      data-howcode-keybinding-layer={settingsOpen ? 'settings' : undefined}
      data-pulse-active={props.directoryScopeLockActive ? 'true' : 'false'}
      data-directory-target-mode={props.activeView === 'skills' ? 'true' : 'false'}
      className="sidebar-shell motion-surface-pulse motion-sidebar-selection-pulse relative"
    >
      <div className="sidebar-shell-row sidebar-shell-row--top">
        {props.activeView === 'skills' ? null : (
          <nav className="sidebar-mode-nav" aria-label="Primary navigation">
            <NavButton
              icon={<Inbox size={16} />}
              label="Inbox"
              active={props.activeView === 'inbox'}
              onClick={() => props.onShowView('inbox')}
            />
            <NavButton
              icon={<MessageSquare size={16} />}
              label="Chats"
              active={props.activeView !== 'inbox' && !props.activeView.startsWith('component:')}
              onClick={props.onShowWorkspace}
            />
            {props.pageViews.map(({ name, id, label }) => (
              <NavButton
                key={name}
                icon={<PanelsTopLeft size={16} />}
                label={label}
                active={props.activeView === id}
                onClick={() => props.onShowView(id)}
              />
            ))}
            {props.sidebarActions}
          </nav>
        )}
      </div>
      <div className="sidebar-shell-row sidebar-shell-row--content">
        <NavigationContent {...props} />
      </div>
      <div className="sidebar-shell-row sidebar-shell-row--footer sidebar-footer">
        <div className="flex items-center gap-1">
          <button
            ref={settingsButtonRef}
            type="button"
            className="sidebar-settings-button min-w-0 flex-1"
            onClick={() => setSettingsOpen((open) => !open)}
            data-open={settingsOpen ? 'true' : 'false'}
            aria-haspopup="menu"
            aria-expanded={settingsOpen}
            aria-controls={settingsMenuId}
          >
            <Settings size={16} />
            <span>Settings</span>
          </button>
          {props.compactMode ? (
            <Tooltip content="Hide sidebar" placement="right">
              <button
                type="button"
                className={cn(
                  iconButtonClass,
                  'h-[34px] w-[34px] shrink-0 rounded-[10px] opacity-80 hover:opacity-100',
                )}
                onClick={props.onToggleSidebar}
                aria-label="Hide sidebar"
              >
                <PanelLeftClose size={15} />
              </button>
            </Tooltip>
          ) : null}
        </div>
        {settingsMenuPresent
          ? props.renderSettingsMenu({
              menuId: settingsMenuId,
              open: settingsOpen,
              panelRef: settingsMenuRef,
              onClose: closeSettings,
            })
          : null}
      </div>
    </aside>
  )
}

export function SidebarNavigation(props: NavigationProps) {
  const directoryTools = useSidebarTools()
  return <SidebarShell {...props} directoryTools={directoryTools} />
}
