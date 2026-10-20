import type { PluginGitProgress } from '@howaboua/howcode-sdk/git-progress'
import { getNonInteractiveGitEnv, runGitWithOptions } from './directory-git/git-runner.js'

const repositoryMissing = /fatal: not a git repository/
const commitId = /^[0-9a-f]{40,64}$/
function notRepository(error: unknown) {
  return (
    error instanceof Error &&
    'code' in error &&
    error.code === 128 &&
    'stderr' in error &&
    typeof error.stderr === 'string' &&
    repositoryMissing.test(error.stderr)
  )
}

/** Unlike renderer best-effort state, this projection must not turn read failures into clean Git. */
export const workspaceProgress: PluginGitProgress = async (path) => {
  const options = {
    env: { ...getNonInteractiveGitEnv(), LC_ALL: 'C', GIT_OPTIONAL_LOCKS: '0' },
    timeout: 3000,
    maxBuffer: 1024 * 1024,
  }
  let output: string
  try {
    output = (
      await runGitWithOptions(
        path,
        ['status', '--porcelain=v2', '--branch', '--untracked-files=all', '-z'],
        options,
      )
    ).stdout
  } catch (error) {
    if (notRepository(error)) return { status: 'not-repository' }
    throw error
  }
  const { branch, head, changedFiles } = parseStatus(output)
  if (head === '(initial)') return { status: 'available', branch, changedFiles, lastCommit: null }
  if (!(head && commitId.test(head)))
    throw new Error('Git status did not identify its HEAD commit.')
  const at = (
    await runGitWithOptions(path, ['show', '--no-patch', '--format=%cI', head], options)
  ).stdout.trim()
  if (!Number.isFinite(Date.parse(at))) throw new Error('Git returned an invalid commit timestamp.')
  return { status: 'available', branch, changedFiles, lastCommit: { id: head, at } }
}

function parseStatus(output: string) {
  let branch: string | null = null
  let head: string | null = null
  let changedFiles = 0
  let renameSource = false
  for (const record of output.split('\0')) {
    if (renameSource) {
      renameSource = false
      continue
    }
    if (record.startsWith('# branch.oid ')) head = record.slice('# branch.oid '.length)
    else if (record.startsWith('# branch.head ')) {
      const name = record.slice('# branch.head '.length)
      branch = name === '(detached)' ? null : name
    } else if (
      record.startsWith('1 ') ||
      record.startsWith('2 ') ||
      record.startsWith('u ') ||
      record.startsWith('? ')
    ) {
      changedFiles += 1
      // A rename record has a second NUL-delimited pathname, not another file record.
      renameSource = record.startsWith('2 ')
    }
  }
  return { branch, head, changedFiles }
}
