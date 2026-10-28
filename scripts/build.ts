import { existsSync } from 'node:fs'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import configuration from '../tsconfig.json'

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

const packages = configuration.references.map((project) => project.path)
for (const directory of packages) {
  await rm(join(directory, 'dist'), { recursive: true, force: true })
}
// Project references build the SDK before checking and emitting its consumers.
const compiler = Bun.spawn(['bun', 'x', 'tsc', '--build', '--force'], {
  stdout: 'inherit',
  stderr: 'inherit',
})
if ((await compiler.exited) !== 0) throw new Error('Package compilation failed.')
for (const directory of packages) {
  await cp('LICENSE', join(directory, 'dist', 'LICENSE'))
  const root = join(directory, 'src')
  for (const file of await cssAssets(root)) {
    const output = join(directory, 'dist', relative(root, file))
    await mkdir(dirname(output), { recursive: true })
    await cp(file, output)
    // A sibling declaration opts a stylesheet into a portable JavaScript string export.
    if (existsSync(`${file}.d.ts`)) {
      const stylesheet = await readFile(file, 'utf8')
      await writeFile(`${output}.js`, `export default ${JSON.stringify(stylesheet)}\n`)
      await cp(`${file}.d.ts`, `${output}.d.ts`)
    }
  }
}
