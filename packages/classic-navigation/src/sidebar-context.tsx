import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import type { SidebarResumeRequest } from '@howaboua/howcode-sdk/sidebar-renderer'
import {
  usePublishSidebarRepository,
  useSidebarRendererInput,
} from '@howaboua/howcode-sdk/sidebar-renderer'
import type {
  SidebarActionInvoker,
  SidebarDirectoryTools,
} from '@howaboua/howcode-sdk/sidebar-worktrees'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { publishSidebarActionFeedback } from './action-feedback.js'
import { guardBranchResume } from './branch-resume-guard.js'
import { useSidebarRepositorySync } from './repository-sync.js'
import { getSidebarGitState, invokeSidebarAction, isSidebarMutation } from './sidebar-client.js'
import { reconcileSidebarAction } from './worktree-post-effects.js'

type SidebarContextValue = SidebarDirectoryTools & { repositoryRevision: number }
export const SidebarContext = createContext<SidebarContextValue | null>(null)
export function SidebarProvider({
  host,
  children,
}: {
  host: PluginRendererHost
  children: ReactNode
}) {
  const input = useSidebarRendererInput()
  const tools = input?.host === host ? input : undefined
  const [repositoryRevision, setRepositoryRevision] = useState(0)
  const repository = useSidebarRepositorySync(host, tools, repositoryRevision)
  const onAction: SidebarActionInvoker = useCallback(
    async (action, payload) => {
      if (!tools) throw new Error('Sidebar workspace capabilities are unavailable.')
      if (!isSidebarMutation(action)) return tools.onAction(action, payload)
      const result = await invokeSidebarAction(host, action, payload)
      await reconcileSidebarAction(tools, action, payload, result)
      setRepositoryRevision((current) => current + 1)
      publishSidebarActionFeedback(tools.notify, action, result)
      return result
    },
    [host, tools],
  )
  const inputRef = useRef<{
    tools: SidebarDirectoryTools | undefined
    onAction: SidebarActionInvoker
  }>({ tools, onAction })
  useLayoutEffect(() => {
    inputRef.current = { tools, onAction }
  }, [tools, onAction])
  useLayoutEffect(
    () => () => {
      inputRef.current.tools = undefined
    },
    [],
  )
  const prepareAction = useCallback((request: SidebarResumeRequest) => {
    const current = inputRef.current
    return current.tools
      ? guardBranchResume(current.tools, current.onAction, request)
      : Promise.resolve(null)
  }, [])
  const getGitState = useCallback(
    (directoryId: string) => getSidebarGitState(host, directoryId),
    [host],
  )
  const publication = useMemo(
    () => ({ ...repository, prepareAction, getGitState }),
    [repository, prepareAction, getGitState],
  )
  usePublishSidebarRepository(publication, Boolean(tools && host.enabled))
  const value = useMemo(
    () => (tools ? { ...tools, onAction, repositoryRevision } : null),
    [tools, onAction, repositoryRevision],
  )
  // Host input arrives in a layout effect after this Provider's first render.
  // Register feature surfaces only once their required capabilities are present.
  return <SidebarContext value={value}>{value ? children : null}</SidebarContext>
}
export function useSidebarTools() {
  const tools = useContext(SidebarContext)
  if (!tools) throw new Error('Sidebar workspace capabilities are unavailable.')
  return tools
}
export function useSidebarCommand(command: string, listener: (event: Event) => void) {
  const { host } = useSidebarTools()
  const handle = useEffectEvent(listener)
  useEffect(() => host.subscribeCommand(command, handle), [host, command])
}
