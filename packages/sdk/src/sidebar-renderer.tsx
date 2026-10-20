import {
  createContext,
  type ReactNode,
  type SetStateAction,
  useContext,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react'
import type { DirectoryGitState, SidebarDirectoryTools } from './sidebar-worktrees.js'

export type SidebarResumeRequest = {
  action: 'composer.send' | 'chat.open'
  directoryId: string | null
  conversationId: string | null
  branchName: string | null
}
export type SidebarRepositorySnapshot = {
  prepareAction?: (request: SidebarResumeRequest) => Promise<string | null>
  getGitState?: (directoryId: string) => Promise<DirectoryGitState | null>
  state: DirectoryGitState | null
  loading: boolean
  updateRepository?: (state: SetStateAction<DirectoryGitState | null>) => void
  setLoading?: (loading: SetStateAction<boolean>) => void
}
const empty: SidebarRepositorySnapshot = { state: null, loading: false }
let activeRepository: { owner: symbol; read: () => SidebarRepositorySnapshot } | null = null
/** Transport adapters read the same feature publication as React consumers, never a parallel cache. */
export function getSidebarRepositorySnapshot() {
  return activeRepository?.read() ?? empty
}
function createSidebarBridge() {
  let input: { owner: symbol; value: SidebarDirectoryTools | undefined } | null = null
  let repository: { owner: symbol; value: SidebarRepositorySnapshot } | null = null
  const conversationShortcuts = new Map<symbol, string>()
  let shortcutConversationIds: ReadonlySet<string> = new Set()
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of listeners) listener()
  }
  const publishShortcutIds = () => {
    shortcutConversationIds = new Set(conversationShortcuts.values())
    notify()
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    input: () => input?.value,
    repository: () => repository?.value ?? empty,
    shortcutConversationIds: () => shortcutConversationIds,
    setConversationShortcut(owner: symbol, conversationId: string | null) {
      if (conversationId === null) {
        if (!conversationShortcuts.delete(owner)) return
      } else {
        if (conversationShortcuts.get(owner) === conversationId) return
        conversationShortcuts.set(owner, conversationId)
      }
      publishShortcutIds()
    },
    releaseConversationShortcut(owner: symbol) {
      if (conversationShortcuts.delete(owner)) publishShortcutIds()
    },
    setInput(owner: symbol, value: SidebarDirectoryTools | undefined) {
      input = { owner, value }
      notify()
    },
    releaseInput(owner: symbol) {
      if (input?.owner === owner) {
        input = null
        notify()
      }
    },
    setRepository(owner: symbol, value: SidebarRepositorySnapshot) {
      repository = { owner, value }
      notify()
    },
    releaseRepository(owner: symbol) {
      if (repository?.owner === owner) {
        repository = null
        notify()
      }
    },
  }
}
const SidebarBridgeContext = createContext<ReturnType<typeof createSidebarBridge> | null>(null)
function useSidebarBridge() {
  const bridge = useContext(SidebarBridgeContext)
  if (!bridge) throw new Error('Sidebar repository host is unavailable.')
  return bridge
}
export function SidebarRendererBridgeProvider({ children }: { children: ReactNode }) {
  const [bridge] = useState(createSidebarBridge)
  return <SidebarBridgeContext value={bridge}>{children}</SidebarBridgeContext>
}
export function usePublishSidebarRendererInput(value: SidebarDirectoryTools | undefined) {
  const bridge = useSidebarBridge()
  const [owner] = useState(() => Symbol('sidebar-input'))
  useLayoutEffect(() => {
    bridge.setInput(owner, value)
  }, [bridge, owner, value])
  useLayoutEffect(() => () => bridge.releaseInput(owner), [bridge, owner])
}
export function useSidebarRendererInput() {
  const bridge = useSidebarBridge()
  return useSyncExternalStore(bridge.subscribe, bridge.input)
}
export function usePublishSidebarRepository(value: SidebarRepositorySnapshot, enabled: boolean) {
  const bridge = useSidebarBridge()
  const [owner] = useState(() => Symbol('sidebar-repository'))
  useLayoutEffect(() => {
    if (enabled) {
      activeRepository = { owner, read: bridge.repository }
      bridge.setRepository(owner, value)
    } else {
      if (activeRepository?.owner === owner) activeRepository = null
      bridge.releaseRepository(owner)
    }
  }, [bridge, owner, value, enabled])
  useLayoutEffect(
    () => () => {
      if (activeRepository?.owner === owner) activeRepository = null
      bridge.releaseRepository(owner)
    },
    [bridge, owner],
  )
}
export function useSidebarRepositorySnapshot() {
  const bridge = useSidebarBridge()
  return useSyncExternalStore(bridge.subscribe, bridge.repository)
}

/** Mounted shortcuts represent these conversations outside the ordinary workspace chat list. */
export function usePublishSidebarConversationShortcut(conversationId: string | null) {
  const bridge = useSidebarBridge()
  const [owner] = useState(() => Symbol('sidebar-conversation-shortcut'))
  useLayoutEffect(() => {
    bridge.setConversationShortcut(owner, conversationId)
  }, [bridge, owner, conversationId])
  useLayoutEffect(() => () => bridge.releaseConversationShortcut(owner), [bridge, owner])
}
export function useSidebarShortcutConversationIds() {
  const bridge = useSidebarBridge()
  return useSyncExternalStore(bridge.subscribe, bridge.shortcutConversationIds)
}
