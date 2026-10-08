import type { GitService } from '../service/contracts.js'
import type { GitRequestHandlers } from './contracts.js'
import {
  cancelRequest,
  commitsRequest,
  contentsRequest,
  diffRequest,
  directoryRequest,
  imageRequest,
  streamRequest,
} from './request-payloads.js'

export function createGitHandlers(git: GitService) {
  return {
    getDirectoryGitState: (request) =>
      git.loadDirectoryGitState(directoryRequest(request).directoryId),
    startDirectoryDiffStream: (request) => {
      const { directoryId, baseline, streamId, includeUntracked } = streamRequest(request)
      return git.startDirectoryDiffStream(directoryId, baseline, streamId, includeUntracked)
    },
    cancelDirectoryDiffStream: async (request) => {
      const { streamId } = cancelRequest(request)
      await git.cancelDirectoryDiffStream(streamId)
      return undefined
    },
    getDirectoryDiffStats: (request) => {
      const { directoryId, baseline, includeUntracked } = diffRequest(request)
      return git.loadDirectoryDiffStats(directoryId, baseline, includeUntracked)
    },
    getDirectoryDiffImagePreview: (request) =>
      git.loadDirectoryDiffImagePreview(imageRequest(request)),
    getDirectoryDiffFileContents: (request) =>
      git.loadDirectoryDiffFileContents(contentsRequest(request)),
    captureDirectoryDiffBaseline: (request) =>
      git.captureDirectoryDiffBaseline(directoryRequest(request).directoryId),
    listDirectoryCommits: (request) => {
      const { directoryId, limit } = commitsRequest(request)
      return git.listDirectoryCommits(directoryId, limit)
    },
  } satisfies GitRequestHandlers
}
