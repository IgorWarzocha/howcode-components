import type { DirectoryGitState, WorkingDirectory } from '@howaboua/howcode-sdk/sidebar-worktrees'
import { useEffect, useMemo, useState } from 'react'
import { getSidebarGitState } from '../sidebar-client.js'
import { useSidebarTools } from '../sidebar-context.js'
export function useDirectoryGitStates(
  visibleDirectories: readonly WorkingDirectory[],
  directoryGitState: DirectoryGitState | null,
) {
  const { host, repositoryRevision, activity } = useSidebarTools()
  const [states, setStates] = useState(new Map<string, DirectoryGitState | null>())
  const [error, setError] = useState<Error | null>(null)
  const directoryKey = visibleDirectories.map((directory) => directory.id).join('\0')
  useEffect(() => {
    let requestId = repositoryRevision
    let cancelled = false
    const refresh = () => {
      const currentRequest = ++requestId
      void Promise.all(
        directoryKey
          .split('\0')
          .filter(Boolean)
          .map(async (id) => [id, await getSidebarGitState(host, id)] as const),
      )
        .then((next) => {
          if (!cancelled && currentRequest === requestId) {
            setStates(new Map(next))
            setError(null)
          }
        })
        .catch((failure) => {
          if (!cancelled && currentRequest === requestId)
            setError(failure instanceof Error ? failure : new Error('Unable to load branches.'))
        })
    }
    refresh()
    const unsubscribe = host.subscribe(refresh)
    const unsubscribeDesktop = activity.subscribeDesktop(refresh)
    return () => {
      cancelled = true
      unsubscribe()
      unsubscribeDesktop()
    }
  }, [host, activity, directoryKey, repositoryRevision])
  const result = useMemo(() => {
    const next = new Map(states)
    if (directoryGitState) next.set(directoryGitState.directoryId, directoryGitState)
    return next
  }, [states, directoryGitState])
  if (error) throw error
  return result
}
