export {
  createInitialTerminalWorkspaceState,
  getTerminalStateForNextView,
  getTerminalStateForOpenedChat,
  getTerminalUtilityReturnState,
  getTerminalVisibilityForSession,
  migrateTerminalVisibility,
  setTerminalVisibleState,
  shouldMigrateTerminalVisibilityForOpenedChat,
} from '@howaboua/howcode-sdk/terminal-state'
export { TerminalComposerControl } from './contribution.js'
export {
  createTerminalClient,
  type TerminalBridge,
  type TerminalClient,
} from './desktop-terminal.js'
export { TerminalDrawerLayer } from './drawer.js'
export { type TerminalRendererHost, TerminalRendererProvider } from './renderer-host.js'
export { TerminalPanel } from './terminal-panel.js'
