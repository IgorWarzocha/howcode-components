import type {
  DirectoryDiffBaseline,
  DirectoryDiffResult,
  DirectoryGitState,
} from '@howaboua/howcode-git/contracts'
import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'

export type Fixture = 'diff' | 'empty' | 'loading' | 'error'
export const fixtureDirectory = '/fixture/component'
const patch = `diff --git a/hello.ts b/hello.ts
index 4f16abc..c45cabc 100644
--- a/hello.ts
+++ b/hello.ts
@@ -1,2 +1,3 @@
 export const greeting = 'Hello'
-export const destination = 'app'
+export const destination = 'component'
+export const standalone = true
`

export function fixtureState(fixture: Fixture): DirectoryGitState {
  return {
    directoryId: fixtureDirectory,
    isGitRepo: true,
    branch: 'feature/component',
    branches: ['main', 'feature/component'],
    defaultBranchName: 'main',
    mainBranchName: 'main',
    devBranchName: null,
    fileCount: fixture === 'empty' ? 0 : 1,
    stagedFileCount: 0,
    unstagedFileCount: fixture === 'empty' ? 0 : 1,
    untrackedFileCount: 0,
    insertions: fixture === 'empty' ? 0 : 2,
    deletions: fixture === 'empty' ? 0 : 1,
    hasOrigin: false,
    originName: null,
    originUrl: null,
    gitOpsModeOverride: null,
    worktrees: [],
  }
}

export function createFixtureHost(fixture: Fixture) {
  const listeners = new Set<(event: unknown) => void>()
  const streams = new Map<string, ReturnType<typeof setTimeout>>()
  const emit = (event: unknown) => {
    for (const listener of listeners) listener(event)
  }
  const result = (baseline: DirectoryDiffBaseline): DirectoryDiffResult => ({
    directoryId: fixtureDirectory,
    diff: fixture === 'empty' ? '' : patch,
    fileCount: fixture === 'empty' ? 0 : 1,
    insertions: fixture === 'empty' ? 0 : 2,
    deletions: fixture === 'empty' ? 0 : 1,
    baseline,
    resolvedBaseline: {
      kind: baseline.kind,
      rev: 'fixture-revision',
      label: 'Fixture baseline',
      commitSha: null,
      shortSha: null,
      subject: null,
      committedAt: null,
      capturedAt: null,
    },
  })
  async function request(method: string, input: unknown): Promise<unknown> {
    if (!input || typeof input !== 'object') throw new Error('Invalid fixture request.')
    const payload = input as { streamId?: string; baseline?: DirectoryDiffBaseline }
    switch (method) {
      case 'getDirectoryGitState':
        return fixtureState(fixture)
      case 'getDirectoryDiffStats':
        return result(payload.baseline ?? { kind: 'head' })
      case 'listDirectoryCommits':
        return []
      case 'cancelDirectoryDiffStream': {
        const timer = streams.get(payload.streamId ?? '')
        if (timer) clearTimeout(timer)
        streams.delete(payload.streamId ?? '')
        return null
      }
      case 'startDirectoryDiffStream': {
        const streamId = payload.streamId ?? crypto.randomUUID()
        if (fixture !== 'loading') {
          streams.set(
            streamId,
            setTimeout(() => {
              streams.delete(streamId)
              if (fixture === 'diff')
                emit({
                  type: 'directory-diff-stream',
                  event: {
                    type: 'chunk',
                    streamId,
                    directoryId: fixtureDirectory,
                    sequence: 0,
                    chunk: patch,
                  },
                })
              const event =
                fixture === 'error'
                  ? {
                      type: 'error',
                      streamId,
                      directoryId: fixtureDirectory,
                      error: 'Fixture: Git diff could not be loaded.',
                    }
                  : {
                      type: 'complete',
                      streamId,
                      directoryId: fixtureDirectory,
                      result: result(payload.baseline ?? { kind: 'head' }),
                    }
              emit({ type: 'directory-diff-stream', event })
            }, 150),
          )
        }
        return { streamId }
      }
      default:
        throw new Error(
          'Fixtures are read-only. Use Live repository for file editing and Git actions.',
        )
    }
  }
  return {
    host: {
      enabled: true,
      retain: false,
      request: async <Result>(method: string, payload: unknown) =>
        (await request(method, payload)) as Result,
      subscribe(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
      subscribeCommand: () => () => undefined,
    } satisfies PluginRendererHost,
    dispose() {
      for (const timer of streams.values()) clearTimeout(timer)
      streams.clear()
      listeners.clear()
    },
  }
}
