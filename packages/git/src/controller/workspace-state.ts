import type { WorkspaceAction, WorkspaceState } from './contracts.js'
export function createGitWorkspaceTransitions<State extends WorkspaceState>() {
  function openGitOpsState(
    state: State,
    action: Extract<WorkspaceAction, { type: 'open-gitops' }>,
  ): State {
    return {
      ...state,
      gitDetailDirectoryId: state.selectedDirectoryId || null,
      selectedDiffFilePath: action.filePath ?? null,
    }
  }

  function closeGitOpsState(state: State): State {
    return {
      ...state,
      gitDetailDirectoryId: null,
      selectedDiffFilePath: null,
    }
  }
  return { 'open-gitops': openGitOpsState, 'close-gitops': closeGitOpsState }
}
