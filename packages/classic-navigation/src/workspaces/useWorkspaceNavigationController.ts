import {
  type DragEndEvent,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { arrayMove } from '@dnd-kit/sortable'
import { useDismissibleLayer } from '@howaboua/howcode-sdk/hooks/useDismissibleLayer'
import type {
  NavigationActionInvoker,
  NavigationChat,
  NavigationWorkspaceState,
} from '@howaboua/howcode-sdk/navigation'
import { DEFAULT_WORKSPACE_ID } from '@howaboua/howcode-sdk/navigation'
import { useSidebarShortcutConversationIds } from '@howaboua/howcode-sdk/sidebar-renderer'
import { type DragEvent, useMemo, useRef, useState } from 'react'
import { workspaceChatDragType } from './workspace-chat-item.js'
import { workspaceDisplayName } from './workspace-name.js'

type UseWorkspaceNavigationControllerInput = {
  chatState: NavigationWorkspaceState | null
  onCreateWorkspace: (name: string) => Promise<unknown>
  onAction: NavigationActionInvoker
}

const EMPTY_WORKSPACES: [] = []

export function useWorkspaceNavigationController({
  chatState,
  onCreateWorkspace,
  onAction,
}: UseWorkspaceNavigationControllerInput) {
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')
  const [openWorkspaceMenuId, setOpenWorkspaceMenuId] = useState<string | null>(null)
  const [editingWorkspaceId, setEditingWorkspaceId] = useState<string | null>(null)
  const [draggingWorkspaceId, setDraggingWorkspaceId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  useDismissibleLayer({
    open: openWorkspaceMenuId !== null,
    onDismiss: () => setOpenWorkspaceMenuId(null),
    refs: [containerRef],
  })
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))
  const normalizedSearchQuery = searchQuery.trim().toLowerCase()
  const shortcutConversationIds = useSidebarShortcutConversationIds()
  const sourceWorkspaces = chatState?.workspaces ?? EMPTY_WORKSPACES
  const listedWorkspaces = useMemo(() => {
    if (shortcutConversationIds.size === 0) return sourceWorkspaces
    return sourceWorkspaces.map((workspace) => ({
      ...workspace,
      chats: workspace.chats.filter(
        (chat) => !(chat.conversationId && shortcutConversationIds.has(chat.conversationId)),
      ),
    }))
  }, [sourceWorkspaces, shortcutConversationIds])
  const workspaces = useMemo(() => {
    if (!normalizedSearchQuery) return listedWorkspaces
    return listedWorkspaces.flatMap((workspace) => {
      const workspaceMatches = workspaceDisplayName(workspace)
        .toLowerCase()
        .includes(normalizedSearchQuery)
      const matchingChats = workspace.chats.filter((chat) =>
        chat.title.toLowerCase().includes(normalizedSearchQuery),
      )
      if (!workspaceMatches && matchingChats.length === 0) return []
      return [{ ...workspace, chats: workspaceMatches ? workspace.chats : matchingChats }]
    })
  }, [normalizedSearchQuery, listedWorkspaces])
  const unassignedChats = useMemo(() => {
    const chats = (chatState?.unassignedChats ?? []).filter(
      (chat) => !(chat.conversationId && shortcutConversationIds.has(chat.conversationId)),
    )
    if (!normalizedSearchQuery) return chats
    return chats.filter((chat) => chat.title.toLowerCase().includes(normalizedSearchQuery))
  }, [chatState?.unassignedChats, normalizedSearchQuery, shortcutConversationIds])
  const workspaceIds = useMemo(
    () =>
      workspaces
        .filter((workspace) => workspace.id !== DEFAULT_WORKSPACE_ID)
        .map((workspace) => workspace.id),
    [workspaces],
  )

  const submitWorkspace = async () => {
    const name = draft.trim()
    if (!name) return
    await onCreateWorkspace(name)
    setDraft('')
    setCreating(false)
  }

  const handleDragStart = (event: DragStartEvent) => {
    if (normalizedSearchQuery) return
    setDraggingWorkspaceId(typeof event.active.id === 'string' ? event.active.id : null)
    setOpenWorkspaceMenuId(null)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingWorkspaceId(null)
    if (normalizedSearchQuery) return
    const { active, over } = event
    if (!over || active.id === over.id || active.id === DEFAULT_WORKSPACE_ID) return
    const oldIndex = sourceWorkspaces.findIndex((workspace) => workspace.id === active.id)
    const targetIndex = sourceWorkspaces.findIndex((workspace) => workspace.id === over.id)
    const newIndex =
      targetIndex === 0 && sourceWorkspaces[0]?.id === DEFAULT_WORKSPACE_ID ? 1 : targetIndex
    if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return
    const nextWorkspaces = arrayMove(sourceWorkspaces, oldIndex, newIndex)
    void onAction('workspace.reorder', {
      workspaceIds: nextWorkspaces.map((workspace) => workspace.id),
    })
  }

  const handleStartEdit = (workspaceId: string, workspaceName: string) => {
    setOpenWorkspaceMenuId(null)
    setEditingWorkspaceId(workspaceId)
    setRenameDraft(workspaceName)
  }

  const handleCancelEdit = () => {
    setEditingWorkspaceId(null)
    setRenameDraft('')
  }

  const handleSubmitEdit = (workspaceId: string) => {
    const nextName = renameDraft.trim()
    if (!nextName) {
      handleCancelEdit()
      return
    }
    const directoryId = sourceWorkspaces.find(
      (workspace) => workspace.id === workspaceId,
    )?.directoryId
    if (directoryId)
      void onAction('directory.edit-name', { directoryId: directoryId, directoryName: nextName })
    else void onAction('workspace.rename', { workspaceId: workspaceId, value: nextName })
    setEditingWorkspaceId(null)
    setRenameDraft('')
  }

  const moveChat = (chat: NavigationChat, workspaceId: string | null) => {
    if (!chat.conversationId) return
    void onAction('chat.move', {
      conversationId: chat.conversationId,
      workspaceId: workspaceId,
    })
  }

  const getDraggedChat = (draggedChatId: string) => {
    const allChats = [
      ...(chatState?.unassignedChats ?? []),
      ...sourceWorkspaces.flatMap((workspace) => workspace.chats),
    ]
    return allChats.find((candidate) => candidate.id === draggedChatId) ?? null
  }

  const handleChatDrop = (event: DragEvent, workspaceId: string | null) => {
    event.preventDefault()
    event.stopPropagation()
    const draggedChatId = event.dataTransfer.getData(workspaceChatDragType)
    const draggedChat = getDraggedChat(draggedChatId)
    if (draggedChat) moveChat(draggedChat, workspaceId)
  }

  return {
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
  }
}
