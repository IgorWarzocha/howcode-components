import { resolveDirectoryIdentity } from '@howaboua/howcode-sdk/node/directory-identity'
import { runKeyedWorkspaceOperation } from '../keyed-workspace-operations.js'

export async function withRootGitMutation<T>(
  rootDirectoryId: string,
  mutation: () => Promise<T>,
): Promise<T> {
  const key = await resolveDirectoryIdentity(rootDirectoryId)
  return runKeyedWorkspaceOperation('root-git', key, mutation)
}
