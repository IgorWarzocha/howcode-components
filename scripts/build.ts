import { cp, mkdir, readdir, rm } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'

async function cssAssets(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name)
      return entry.isDirectory() ? cssAssets(path) : path.endsWith('.css') ? [path] : []
    }),
  )
  return files.flat()
}

for (const name of ['sdk', 'git', 'intelligent-ui']) {
  await rm(`packages/${name}/dist`, { recursive: true, force: true })
  // TypeScript owns both ESM/automatic JSX runtime emission and declarations.
  const compiler = Bun.spawn(
    ['bun', 'x', 'tsc', '-p', name === 'sdk' ? 'tsconfig.json' : `packages/${name}/tsconfig.json`],
    { stdout: 'inherit', stderr: 'inherit' },
  )
  if ((await compiler.exited) !== 0) throw new Error(`Package compilation failed: ${name}`)
  const root = `packages/${name}/src`
  for (const file of await cssAssets(root)) {
    const output = join(`packages/${name}/dist`, relative(root, file))
    await mkdir(dirname(output), { recursive: true })
    await cp(file, output)
  }
}
