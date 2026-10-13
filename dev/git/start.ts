import { execFileSync } from 'node:child_process'
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
if (args.length > 0 && (args.length !== 2 || args[0] !== '--repo')) {
  throw new Error('Usage: bun run dev:git [--repo /absolute/path/to/disposable/repo]')
}
const disposable = args.length === 0
const repository = disposable
  ? await mkdtemp(join(tmpdir(), 'howcode-git-harness-'))
  : await realpath(resolve(args[1] ?? ''))
const children: ReturnType<typeof Bun.spawn>[] = []
let stopping = false

async function stop(code: number) {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill('SIGTERM')
  await Promise.all(children.map((child) => child.exited))
  if (disposable) await rm(repository, { recursive: true, force: true })
  process.exit(code)
}
process.on('SIGINT', () => void stop(0))
process.on('SIGTERM', () => void stop(0))

try {
  if (disposable) {
    const git = (...parameters: string[]) => execFileSync('git', ['-C', repository, ...parameters])
    git('init', '-b', 'main')
    git('config', 'user.name', 'Component developer')
    git('config', 'user.email', 'component@example.invalid')
    await writeFile(join(repository, 'hello.ts'), "export const greeting = 'Hello'\n")
    git('add', '.')
    git('commit', '-m', 'Initial disposable fixture')
    await writeFile(join(repository, 'hello.ts'), "export const greeting = 'Hello, component'\n")
    await writeFile(
      join(repository, 'notes.md'),
      '# New work\n\nA disposable Git development repository.\n',
    )
  } else {
    const root = await realpath(
      execFileSync('git', ['-C', repository, 'rev-parse', '--show-toplevel'], {
        encoding: 'utf8',
      }).trim(),
    )
    if (root !== repository)
      throw new Error(`Select the repository root, not a subdirectory: ${root}`)
  }
  // Node consumes ordinary built public contributions, never Bun service semantics.
  const build = Bun.spawn(['bun', 'run', 'build'], { stdout: 'inherit', stderr: 'inherit' })
  children.push(build)
  if ((await build.exited) !== 0) throw new Error('Component build failed.')
  const result = await Bun.build({
    entrypoints: ['dev/git/server.ts'],
    outdir: 'node_modules/.cache/git-harness',
    target: 'node',
    packages: 'external',
  })
  if (!result.success) throw new AggregateError(result.logs, 'Harness service build failed.')
  const env = {
    ...process.env,
    GIT_HARNESS_REPO: repository,
    GIT_HARNESS_TOKEN: crypto.randomUUID(),
  }
  const node = Bun.spawn(['node', 'node_modules/.cache/git-harness/server.js'], {
    env,
    stdout: 'inherit',
    stderr: 'inherit',
  })
  children.push(node)
  const vite = Bun.spawn(['bun', 'x', 'vite', '--config', 'dev/git/vite.config.mts'], {
    env,
    stdout: 'inherit',
    stderr: 'inherit',
  })
  children.push(vite)
  console.log(
    `Git component: http://127.0.0.1:5184\nLive repository: ${repository}\n${disposable ? 'Disposable repository is removed on exit.' : 'Live actions mutate this explicitly selected repository.'}`,
  )
  const code = await Promise.race([node.exited, vite.exited])
  await stop(code || 1)
} catch (error) {
  console.error(error)
  await stop(1)
}
