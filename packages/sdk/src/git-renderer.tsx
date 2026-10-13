import {
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react'
import type { DockLayout } from './workspace-dock.js'

/** Git owns review/diff state; the shell owns its stable chat and composer subtree. */
export type GitPresentation = {
  revision: string | undefined
  preferences?: unknown
  layout: DockLayout
  updateLayout: (patch: Partial<DockLayout>) => void
  detail: ReactNode
  detailOpen: boolean
  layoutRevision: number
}

function createGitRendererBridge() {
  let input: { owner: symbol; value: unknown } | null = null
  let presentation: { owner: symbol; value: GitPresentation } | null = null
  const listeners = new Set<() => void>()
  const publish = () => {
    for (const listener of listeners) listener()
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    input: () => input?.value,
    presentation: () => presentation?.value ?? null,
    setInput(owner: symbol, value: unknown) {
      input = { owner, value }
      publish()
    },
    releaseInput(owner: symbol) {
      if (input?.owner === owner) {
        input = null
        publish()
      }
    },
    setPresentation(owner: symbol, value: GitPresentation) {
      presentation = { owner, value }
      publish()
    },
    releasePresentation(owner: symbol) {
      if (presentation?.owner === owner) {
        presentation = null
        publish()
      }
    },
  }
}

const GitRendererBridgeContext = createContext<ReturnType<typeof createGitRendererBridge> | null>(
  null,
)
function useGitRendererBridge() {
  const bridge = useContext(GitRendererBridgeContext)
  if (!bridge) throw new Error('The Git renderer placement bridge is unavailable.')
  return bridge
}

export function GitRendererBridgeProvider({ children }: { children: ReactNode }) {
  const [bridge] = useState(createGitRendererBridge)
  return <GitRendererBridgeContext value={bridge}>{children}</GitRendererBridgeContext>
}

export function usePublishGitRendererInput(input: unknown) {
  const bridge = useGitRendererBridge()
  const [owner] = useState(() => Symbol('git-input'))
  useLayoutEffect(() => {
    bridge.setInput(owner, input)
  }, [bridge, owner, input])
  useLayoutEffect(() => () => bridge.releaseInput(owner), [bridge, owner])
}

export function useGitRendererInput() {
  const bridge = useGitRendererBridge()
  return useSyncExternalStore(bridge.subscribe, bridge.input)
}

export function usePublishGitPresentation(value: GitPresentation) {
  const bridge = useGitRendererBridge()
  const [owner] = useState(() => Symbol('git-presentation'))
  useLayoutEffect(() => {
    bridge.setPresentation(owner, value)
  }, [bridge, owner, value])
  useLayoutEffect(() => () => bridge.releasePresentation(owner), [bridge, owner])
}

export function useGitPresentation() {
  const bridge = useGitRendererBridge()
  return useSyncExternalStore(bridge.subscribe, bridge.presentation)
}
