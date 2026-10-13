import { useInstalledPlugin } from '@howaboua/howcode-sdk/installed-plugins'
import { createContext, type ReactNode, useContext, useEffect, useEffectEvent } from 'react'
import type { GitDiffEvent } from './contracts.js'
import { createGitClient, type GitClient } from './query.js'

export type GitRendererHost = {
  revision?: string | undefined
  enabled: boolean
  client: GitClient
  subscribeDiffEvents: (listener: (event: GitDiffEvent) => void) => () => void
  subscribeCommand: (
    command: 'gitops.toggleChangedFiles',
    listener: (event: Event) => void,
  ) => () => void
}
// Uncomposed feature hooks stay disabled so unrelated shell presentations can render.
const absentGitHost: GitRendererHost = {
  enabled: false,
  client: createGitClient(() => undefined),
  subscribeDiffEvents: () => () => undefined,
  subscribeCommand: () => () => undefined,
}
const GitRendererContext = createContext<GitRendererHost | null>(null)

export function GitRendererProvider({
  host,
  children,
}: {
  host: GitRendererHost
  children: ReactNode
}) {
  return <GitRendererContext value={host}>{children}</GitRendererContext>
}
export function useGitRendererHost() {
  const host = useContext(GitRendererContext)
  const installed = useInstalledPlugin('@howaboua/howcode-git')
  if (!host && installed) throw new Error('Installed Git renderer is missing its provider.')
  return host ?? absentGitHost
}
export function useGitEnabled() {
  return useGitRendererHost().enabled
}
export function useGitCommand(
  command: 'gitops.toggleChangedFiles',
  listener: (event: Event) => void,
) {
  const { subscribeCommand } = useGitRendererHost()
  const onCommand = useEffectEvent(listener)
  useEffect(() => subscribeCommand(command, onCommand), [subscribeCommand, command])
}
