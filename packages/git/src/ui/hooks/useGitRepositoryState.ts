import { gitQueryKeys } from '@howaboua/howcode-sdk/git-query-keys'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useGitRendererHost } from '../renderer-host.js'

/** GitOps does not depend on Sidebar's independently managed repository projection. */
export function useGitRepositoryState(directoryId: string) {
  const host = useGitRendererHost()
  const query = useQuery({
    queryKey: [
      ...gitQueryKeys.directoryGitState(directoryId),
      'git-renderer',
      host.revision ?? null,
    ],
    queryFn: () => host.client.getDirectoryGitStateQuery(directoryId),
    enabled: host.enabled && Boolean(directoryId),
    refetchInterval: 2000,
  })
  const { refetch } = query
  useEffect(() => {
    if (!(host.enabled && directoryId)) return
    return host.subscribeDiffEvents((event) => {
      if (event.event.directoryId === directoryId) void refetch()
    })
  }, [host, directoryId, refetch])
  return query
}
