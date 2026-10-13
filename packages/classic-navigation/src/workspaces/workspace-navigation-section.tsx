import { closestCorners, DndContext } from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { IconButton } from '@howaboua/howcode-sdk/common/icon-button'
import type {
  NavigationActionInvoker,
  NavigationChat,
  NavigationProps,
  NavigationWorkspaceState,
  Workspace,
} from '@howaboua/howcode-sdk/navigation'
import { DEFAULT_WORKSPACE_ID } from '@howaboua/howcode-sdk/navigation'
import type { PluginConversation } from '@howaboua/howcode-sdk/plugins'
import { FolderPlus, Plus, Search } from 'lucide-react'
import { type ReactNode, useRef } from 'react'
import { useNavigationCommand } from '../use-navigation-command.js'
import { GeneralWorkspaceGroup } from './general-workspace-group.js'
import { SortableWorkspaceItem } from './sortable-workspace-item.js'
import { useWorkspaceNavigationController } from './useWorkspaceNavigationController.js'
import { WorkspaceActionMenu } from './workspace-action-menu.js'
import { NavigationChatItem } from './workspace-chat-item.js'
import { workspaceDisplayName } from './workspace-name.js'
import { WorkspaceRow } from './workspace-row.js'

type WorkspaceNavigationSectionProps = {
  chatState: NavigationWorkspaceState | null
  selectedWorkspaceId: string | null
  selectedChatId: string | null
  onCreateWorkspace: (name: string) => Promise<unknown>
  onSelectWorkspace: (workspaceId: string | null) => void
  onChatOpen: (
    directoryId: string,
    chatId: string,
    conversationId: string,
    composerProfile?: 'general' | 'coding',
  ) => void
  onNewChat: (workspaceId: string | null) => void
  onAction: NavigationActionInvoker
  folderCreation?: ReactNode
  renderDirectoryTools?: (directoryId: string) => ReactNode
  host: NavigationProps['host']
  layoutActions: NavigationProps['layoutActions']
  renderWorkspaceSidebar: NavigationProps['renderWorkspaceSidebar']
  renderWorkspaceActions: NavigationProps['renderWorkspaceActions']
}

export function WorkspaceNavigationSection({
  chatState,
  selectedWorkspaceId,
  selectedChatId,
  onCreateWorkspace,
  onSelectWorkspace,
  onChatOpen,
  onNewChat,
  onAction,
  folderCreation,
  renderDirectoryTools,
  host,
  layoutActions,
  renderWorkspaceSidebar,
  renderWorkspaceActions,
}: WorkspaceNavigationSectionProps) {
  const searchInputRef = useRef<HTMLInputElement>(null)
  const {
    containerRef,
    creating,
    draft,
    draggingWorkspaceId,
    editingWorkspaceId,
    workspaceIds,
    workspaces,
    handleCancelEdit,
    handleDragEnd,
    handleDragStart,
    handleStartEdit,
    handleSubmitEdit,
    handleChatDrop,
    openWorkspaceMenuId,
    renameDraft,
    searchQuery,
    sensors,
    setCreating,
    setDraft,
    setDraggingWorkspaceId,
    setOpenWorkspaceMenuId,
    setRenameDraft,
    setSearchQuery,
    submitWorkspace,
    unassignedChats,
  } = useWorkspaceNavigationController({ chatState, onCreateWorkspace, onAction })

  useNavigationCommand(host, (event) => {
    event.preventDefault()
    searchInputRef.current?.focus()
    searchInputRef.current?.select()
  })

  const activeWorkspaceId =
    workspaces.find((workspace) => workspace.chats.some((chat) => chat.id === selectedChatId))
      ?.id ?? selectedWorkspaceId

  const renderChat = (chat: NavigationChat, workspaceId: string | null) => (
    <NavigationChatItem
      key={chat.id}
      chat={chat}
      workspaceId={workspaceId}
      selectedChatId={selectedChatId}
      onAction={onAction}
      onChatDrop={handleChatDrop}
      onChatOpen={onChatOpen}
    />
  )

  const renderWorkspace = (workspace: Workspace) => {
    const openConversation = (conversation: PluginConversation) => {
      onSelectWorkspace(workspace.id)
      onChatOpen(
        conversation.directoryId,
        conversation.id,
        conversation.id,
        conversation.composerProfile,
      )
    }
    const contributions = renderWorkspaceSidebar({
      workspaceId: workspace.id,
      onOpenConversation: openConversation,
    })
    const isExpanded = !workspace.collapsed
    const effectiveIsExpanded = isExpanded && draggingWorkspaceId !== workspace.id
    const workspaceMenuOpen = openWorkspaceMenuId === workspace.id
    const workspaceId = `chat-workspace-threads-${workspace.id}`
    const actionMenuId = `chat-workspace-actions-${workspace.id}`
    const isDefault = workspace.id === DEFAULT_WORKSPACE_ID
    const canSaveLayout = [...workspace.chats, ...(isDefault ? unassignedChats : [])].some(
      (chat) => chat.id === selectedChatId && chat.conversationId === layoutActions?.conversationId,
    )
    const displayName = workspaceDisplayName(workspace)
    const actionMenu = (
      <WorkspaceActionMenu
        open={workspaceMenuOpen && editingWorkspaceId !== workspace.id}
        id={actionMenuId}
        workspaceId={workspace.id}
        canSaveLayout={canSaveLayout}
        onSaveLayout={() => layoutActions?.saveDefault()}
        onRename={() => handleStartEdit(workspace.id, workspace.name)}
        onClose={() => setOpenWorkspaceMenuId(null)}
        renderWorkspaceActions={renderWorkspaceActions}
        onOpenConversation={openConversation}
      />
    )
    if (isDefault) {
      return (
        <GeneralWorkspaceGroup
          key={workspace.id}
          collapsed={workspace.collapsed}
          menuOpen={workspaceMenuOpen}
          menuId={actionMenuId}
          onCollapse={(value) => {
            void onAction('workspace.collapse', { workspaceId: workspace.id, value })
          }}
          onToggleMenu={() => setOpenWorkspaceMenuId(workspaceMenuOpen ? null : workspace.id)}
          menu={actionMenu}
        >
          {contributions}
          <ul
            className="sidebar-tree-item"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => handleChatDrop(event, workspace.id)}
          >
            {unassignedChats.map((chat) => renderChat(chat, null))}
            {workspace.chats.map((chat) => renderChat(chat, workspace.id))}
          </ul>
        </GeneralWorkspaceGroup>
      )
    }

    const expandedChats = effectiveIsExpanded ? (
      <>
        {contributions}
        <ul
          id={workspaceId}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => handleChatDrop(event, workspace.id)}
        >
          {workspace.chats.map((chat) => renderChat(chat, workspace.id))}
          {workspace.directoryId && activeWorkspaceId === workspace.id
            ? renderDirectoryTools?.(workspace.directoryId)
            : null}
        </ul>
      </>
    ) : null
    return (
      <SortableWorkspaceItem key={workspace.id} workspaceId={workspace.id}>
        {({ dragHandleProps, isDragging }) => (
          <ul
            className="sidebar-tree-item"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => handleChatDrop(event, workspace.id)}
          >
            <div className="relative">
              <WorkspaceRow
                actionMenuId={actionMenuId}
                actionMenuOpen={workspaceMenuOpen}
                dragHandleProps={dragHandleProps}
                isActive={activeWorkspaceId === workspace.id}
                isDragging={isDragging}
                isExpanded={effectiveIsExpanded}
                name={displayName}
                renameDraft={renameDraft}
                isEditing={editingWorkspaceId === workspace.id}
                workspaceId={workspaceId}
                onCancelEdit={handleCancelEdit}
                onChangeRenameDraft={setRenameDraft}
                onCreateSession={() => {
                  onSelectWorkspace(workspace.id)
                  onNewChat(workspace.id)
                  setOpenWorkspaceMenuId(null)
                }}
                onEdit={() => handleStartEdit(workspace.id, workspace.name)}
                onSelect={() => {
                  onSelectWorkspace(workspace.id)
                  setOpenWorkspaceMenuId(null)
                }}
                onSubmitEdit={() => handleSubmitEdit(workspace.id)}
                onToggleActions={() =>
                  setOpenWorkspaceMenuId((current) =>
                    current === workspace.id ? null : workspace.id,
                  )
                }
                onToggleExpanded={() =>
                  void onAction('workspace.collapse', {
                    workspaceId: workspace.id,
                    value: !workspace.collapsed,
                  })
                }
              />

              {actionMenu}
            </div>

            {expandedChats}
          </ul>
        )}
      </SortableWorkspaceItem>
    )
  }

  return (
    <div ref={containerRef} className="sidebar-project-tree">
      <div className="sidebar-toolbar sidebar-toolbar--chat mb-2">
        <label
          className="sidebar-search-field"
          data-active={searchQuery.trim().length > 0 ? 'true' : 'false'}
        >
          <Search size={14} className="sidebar-search-icon" />
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search"
            className="sidebar-search-input"
            aria-label="Search chats"
          />
        </label>
        <div className="sidebar-action-group">
          {folderCreation}
          <IconButton
            label="New workspace"
            tooltipPlacement="right"
            onClick={() => setCreating((current) => !current)}
            icon={<FolderPlus size={15} />}
          />
        </div>
      </div>
      {creating ? (
        <form
          className="mb-2 px-1"
          onSubmit={(event) => {
            event.preventDefault()
            void submitWorkspace()
          }}
        >
          <input
            className="sidebar-project-input w-full"
            aria-label="Workspace name"
            value={draft}
            placeholder="Workspace name"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setCreating(false)
            }}
          />
        </form>
      ) : null}
      <div className="sidebar-tree-item mb-2">
        <button
          type="button"
          className="sidebar-row-surface sidebar-project-row w-full"
          onClick={() => {
            onSelectWorkspace(null)
            onNewChat(null)
          }}
        >
          <span className="sidebar-project-toggle" data-can-toggle="false">
            <Plus size={14} className="sidebar-project-icon sidebar-project-origin-icon" />
          </span>
          <span className="sidebar-project-button cursor-pointer">
            <span className="sidebar-project-title">New chat</span>
          </span>
        </button>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragStart={handleDragStart}
        onDragCancel={() => setDraggingWorkspaceId(null)}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={workspaceIds} strategy={verticalListSortingStrategy}>
          {workspaces
            .filter((workspace) => workspace.id === DEFAULT_WORKSPACE_ID)
            .map(renderWorkspace)}
          {!workspaces.some((workspace) => workspace.id === DEFAULT_WORKSPACE_ID) &&
          unassignedChats.length > 0 ? (
            <details open className="sidebar-navigation-group">
              <summary>General</summary>
              <ul
                className="sidebar-tree-item"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => handleChatDrop(event, null)}
              >
                {unassignedChats.map((chat) => renderChat(chat, null))}
              </ul>
            </details>
          ) : null}
          <details open className="sidebar-navigation-group">
            <summary>Workspaces</summary>
            {workspaces
              .filter((workspace) => workspace.id !== DEFAULT_WORKSPACE_ID)
              .map(renderWorkspace)}
          </details>
        </SortableContext>
      </DndContext>
    </div>
  )
}
