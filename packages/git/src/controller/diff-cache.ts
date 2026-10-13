import { gitQueryKeys as desktopQueryKeys } from '@howaboua/howcode-sdk/git-query-keys'
import { notifyDirectoryDiffInvalidated } from '../ui/index.js'

type QueryClientLike = {
  invalidateQueries: (filters: { queryKey: readonly unknown[] }) => Promise<unknown> | unknown
}

export function invalidateDirectoryWorktreeQueries({
  directoryId,
  queryClient,
}: {
  directoryId: string
  queryClient: QueryClientLike
}) {
  notifyDirectoryDiffInvalidated(directoryId)
  void queryClient.invalidateQueries({
    queryKey: desktopQueryKeys.directoryDiffStatsPrefix(directoryId),
  })
  void queryClient.invalidateQueries({
    queryKey: desktopQueryKeys.directoryDiffImagePreviewPrefix(directoryId),
  })
  void queryClient.invalidateQueries({
    queryKey: desktopQueryKeys.directoryCommitsPrefix(directoryId),
  })
}
