export type TerminalWorkspaceState = {
  activeView: string
  selectedDirectoryId: string | null
  selectedConversationId: string | null
  selectedChatId: string | null
  terminalVisible: boolean
  workspaceTerminalVisibleByWorkspace: Record<string, boolean>
  terminalVisibleBySession: Record<string, boolean>
}
export type TerminalOpenChatSelection = {
  directoryId: string
  conversationId: string
  chatId: string
}
const isLocalConversationId = (id: string) => id.startsWith('local://')

export function getTerminalVisibilityForSession(
  terminalVisibleBySession: Record<string, boolean>,
  conversationId: string | null,
) {
  return conversationId ? (terminalVisibleBySession[conversationId] ?? false) : false
}

export function migrateTerminalVisibility(
  terminalVisibleBySession: Record<string, boolean>,
  fromConversationId: string | null,
  toConversationId: string,
) {
  if (!fromConversationId || fromConversationId === toConversationId)
    return terminalVisibleBySession
  if (!isLocalConversationId(fromConversationId) || isLocalConversationId(toConversationId)) {
    return terminalVisibleBySession
  }
  if (Object.hasOwn(terminalVisibleBySession, toConversationId)) return terminalVisibleBySession
  if (!Object.hasOwn(terminalVisibleBySession, fromConversationId)) return terminalVisibleBySession

  return {
    ...terminalVisibleBySession,
    [toConversationId]: terminalVisibleBySession[fromConversationId] ?? false,
  }
}

export function shouldMigrateTerminalVisibilityForOpenedChat(
  state: TerminalWorkspaceState,
  action: TerminalOpenChatSelection,
) {
  if (
    state.activeView === 'directory' &&
    state.selectedDirectoryId === action.directoryId &&
    (state.workspaceTerminalVisibleByWorkspace[action.directoryId] ?? false)
  ) {
    return true
  }

  if (
    state.activeView !== 'chat' ||
    !state.selectedConversationId ||
    state.selectedConversationId === action.conversationId
  ) {
    return false
  }

  if (state.selectedChatId === action.chatId) {
    return !Object.hasOwn(state.terminalVisibleBySession, action.conversationId)
  }

  return false
}

export function getTerminalStateForNextView(state: TerminalWorkspaceState, nextView: string) {
  const getWorkspaceTerminalVisible = () => {
    if (state.selectedConversationId) {
      return getTerminalVisibilityForSession(
        state.terminalVisibleBySession,
        state.selectedConversationId,
      )
    }
    return state.selectedDirectoryId
      ? (state.workspaceTerminalVisibleByWorkspace[state.selectedDirectoryId] ?? false)
      : false
  }

  return {
    terminalVisible:
      nextView === 'chat'
        ? getTerminalVisibilityForSession(
            state.terminalVisibleBySession,
            state.selectedConversationId,
          )
        : nextView === 'directory'
          ? getWorkspaceTerminalVisible()
          : state.terminalVisible,
  }
}

export function setTerminalVisibleState<State extends TerminalWorkspaceState>(
  state: State,
  visible: boolean,
): State {
  if (!state.selectedConversationId) {
    if (!state.selectedDirectoryId) return { ...state, terminalVisible: visible }
    return {
      ...state,
      terminalVisible: visible,
      workspaceTerminalVisibleByWorkspace: {
        ...state.workspaceTerminalVisibleByWorkspace,
        [state.selectedDirectoryId]: visible,
      },
    }
  }
  return {
    ...state,
    terminalVisible: visible,
    terminalVisibleBySession: {
      ...state.terminalVisibleBySession,
      [state.selectedConversationId]: visible,
    },
  }
}

export function createInitialTerminalWorkspaceState() {
  return {
    terminalVisible: false,
    workspaceTerminalVisibleByWorkspace: {},
    terminalVisibleBySession: {},
  }
}

export function getTerminalUtilityReturnState(state: TerminalWorkspaceState) {
  return {
    terminalVisible: state.terminalVisible,
    workspaceTerminalVisibleByWorkspace: state.workspaceTerminalVisibleByWorkspace,
  }
}

export function getTerminalStateForOpenedChat(
  state: TerminalWorkspaceState,
  action: TerminalOpenChatSelection,
) {
  const nextTerminalVisibleBySession = shouldMigrateTerminalVisibilityForOpenedChat(state, action)
    ? {
        ...state.terminalVisibleBySession,
        [action.conversationId]:
          state.activeView === 'directory'
            ? (state.workspaceTerminalVisibleByWorkspace[action.directoryId] ?? false)
            : getTerminalVisibilityForSession(
                state.terminalVisibleBySession,
                state.selectedConversationId,
              ),
      }
    : state.terminalVisibleBySession
  return {
    terminalVisible: getTerminalVisibilityForSession(
      nextTerminalVisibleBySession,
      action.conversationId,
    ),
    terminalVisibleBySession: nextTerminalVisibleBySession,
  }
}
