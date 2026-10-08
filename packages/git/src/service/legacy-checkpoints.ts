import { stat } from 'node:fs/promises'
import { runProcessProbe } from '@howaboua/howcode-sdk/node/process-probe'
import * as Effect from 'effect/Effect'
import { formatGitCommandError, getNonInteractiveGitEnv } from './directory-git/git-runner.js'

const legacyCheckpointRefPrefix = 'refs/howcode/checkpoints'
function hasErrorCode(error: unknown, code: string) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code
}

function runMigrationGitProbe(directoryId: string, args: string[], stdin?: string | undefined) {
  return runProcessProbe({
    executable: 'git',
    args,
    cwd: directoryId,
    env: getNonInteractiveGitEnv(),
    ...(stdin === undefined ? {} : { stdin }),
    timeout: 10_000,
    timeoutMessage: `Timed out migrating legacy Git state for ${directoryId}`,
    maxOutputBytes: 1024 * 1024 * 4,
  })
}

const runMigrationGit = Effect.fnUntraced(function* (
  directoryId: string,
  args: string[],
  stdin?: string | undefined,
) {
  const result = yield* runMigrationGitProbe(directoryId, args, stdin)
  if (result.exitCode !== 0) {
    return yield* Effect.fail(
      Object.assign(new Error(`Git exited with code ${result.exitCode ?? 'unknown'}.`), result),
    )
  }
  return result.stdout
})

const isGitRepository = Effect.fnUntraced(function* (directoryId: string) {
  const isDirectory = yield* Effect.tryPromise(() => stat(directoryId)).pipe(
    Effect.map((metadata) => metadata.isDirectory()),
    Effect.catch((error) =>
      hasErrorCode(error.cause, 'ENOENT') ? Effect.succeed(false) : Effect.fail(error),
    ),
  )
  if (!isDirectory) return false

  const result = yield* runMigrationGitProbe(directoryId, ['rev-parse', '--is-inside-work-tree'])
  return result.exitCode === 0 && result.stdout.trim() === 'true'
})

export const purgeLegacyCheckpointRefsForDirectory = Effect.fnUntraced(function* (
  directoryId: string,
) {
  if (!(yield* isGitRepository(directoryId))) {
    return true
  }

  return yield* Effect.gen(function* () {
    const stdout = yield* runMigrationGit(directoryId, [
      'for-each-ref',
      '--format=%(refname)',
      legacyCheckpointRefPrefix,
    ])
    const refs = stdout
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    if (refs.length === 0) {
      return true
    }

    yield* runMigrationGit(
      directoryId,
      ['update-ref', '--stdin'],
      `start\n${refs.map((ref) => `delete ${ref}`).join('\n')}\ncommit\n`,
    )
    return true
  }).pipe(
    Effect.catch((error) =>
      Effect.sync(() => {
        console.warn(
          `Failed to purge legacy checkpoint refs for ${directoryId}: ${formatGitCommandError(error)}`,
        )
        return false
      }),
    ),
  )
})
