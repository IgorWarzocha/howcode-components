import { mkdir } from 'node:fs/promises'
import configuration from '../tsconfig.json'

await mkdir('dist', { recursive: true })
for (const { path } of configuration.references) {
  const process = Bun.spawn(['bun', 'pm', 'pack', '--destination', '../../dist'], {
    cwd: path,
    stdout: 'inherit',
    stderr: 'inherit',
  })
  if ((await process.exited) !== 0) throw new Error(`Packing ${path} failed`)
}
