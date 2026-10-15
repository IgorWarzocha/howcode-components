import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import configuration from '../tsconfig.json'

await mkdir('dist', { recursive: true })
const artifacts: { name: string; version: string; filename: string; sha256: string }[] = []
for (const { path } of configuration.references) {
  const process = Bun.spawn(['bun', 'pm', 'pack', '--destination', '../../dist'], {
    cwd: path,
    stdout: 'inherit',
    stderr: 'inherit',
  })
  if ((await process.exited) !== 0) throw new Error(`Packing ${path} failed`)
  const { name, version } = await Bun.file(join(path, 'package.json')).json()
  const basename = `${name.replace(/^@/, '').replaceAll('/', '-')}-${version}`
  const canonical = join('dist', `${basename}.tgz`)
  const sha256 = createHash('sha256')
    .update(await readFile(canonical))
    .digest('hex')
  const filename = `${basename}-${sha256.slice(0, 8)}.tgz`
  await copyFile(canonical, join('dist', filename))
  artifacts.push({ name, version, filename, sha256 })
}
await writeFile('dist/artifacts.json', `${JSON.stringify(artifacts, null, 2)}\n`)
