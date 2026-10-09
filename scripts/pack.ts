import { mkdir } from 'node:fs/promises'

await mkdir('dist', { recursive: true })
for (const name of ['sdk', 'git', 'intelligent-ui']) {
  const process = Bun.spawn(['bun', 'pm', 'pack', '--destination', '../../dist'], {
    cwd: `packages/${name}`,
    stdout: 'inherit',
    stderr: 'inherit',
  })
  if ((await process.exited) !== 0) throw new Error(`Packing ${name} failed`)
}
