import type { DirectoryFileWriteRequest, DirectoryFileWriteResult } from '../../contracts.js'

export type GitOpsFileActions = {
  write: (request: DirectoryFileWriteRequest) => Promise<DirectoryFileWriteResult>
}
