import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import configuration from '../tsconfig.json'

type Manifest = {
  name: string
  version: string
  private?: boolean
  dependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}
type Artifact = { name: string; version: string; filename: string; sha256: string }

const registry = 'https://registry.npmjs.org'
const stableVersion = /^\d+\.\d+\.\d+$/
const nonRegistrySource = /^(file:|workspace:|link:|https?:|git)/
const localSource = /^(file:|link:)/
const [mode, selection = 'all', ...flags] = Bun.argv.slice(2)
if (!['preflight', 'dry-run', 'publish'].includes(mode ?? '') || flags.some((f) => f !== '--ci')) {
  throw new Error(
    'Usage: bun scripts/release.ts <preflight|dry-run|publish> [all|sdk,git,...] [--ci]',
  )
}
const packages: { path: string; manifest: Manifest }[] = []
for (const { path } of configuration.references) {
  const manifest: Manifest = await Bun.file(join(path, 'package.json')).json()
  packages.push({ path, manifest })
}
const requested = selection.split(',')
const selected = packages.filter(
  ({ path }) => selection === 'all' || requested.includes(path.slice(9)),
)
if (selected.length === 0 || (selection !== 'all' && selected.length !== new Set(requested).size)) {
  throw new Error(
    'Unknown or empty package selection. Use package directory names, for example sdk,git.',
  )
}
// The SDK is the only workspace runtime/peer dependency. Keep its publication first.
selected.sort((a, b) => Number(b.path === 'packages/sdk') - Number(a.path === 'packages/sdk'))

const metadata = new Map<string, Promise<Record<string, unknown> | null>>()
function registryPackage(name: string) {
  let result = metadata.get(name)
  if (!result) {
    result = (async () => {
      const response = await fetch(`${registry}/${encodeURIComponent(name)}`, {
        signal: AbortSignal.timeout(30_000),
      })
      if (response.status === 404) return null
      if (!response.ok) throw new Error(`Registry ${response.status}: ${name}`)
      const data: { versions?: Record<string, unknown> } = await response.json()
      if (!data.versions) throw new Error(`Invalid registry metadata: ${name}`)
      return data.versions
    })()
    metadata.set(name, result)
  }
  return result
}

async function dependencyErrors(manifest: Manifest) {
  const errors: string[] = []
  for (const dependencies of [
    manifest.dependencies,
    manifest.optionalDependencies,
    manifest.peerDependencies,
  ]) {
    for (const [name, range] of Object.entries(dependencies ?? {})) {
      if (nonRegistrySource.test(range)) {
        errors.push(`${manifest.name}: non-registry dependency ${name}@${range}`)
        continue
      }
      const planned = selected.find((entry) => entry.manifest.name === name)
      if (planned && Bun.semver.satisfies(planned.manifest.version, range)) continue
      const versions = await registryPackage(name)
      if (
        !(versions && Object.keys(versions).some((version) => Bun.semver.satisfies(version, range)))
      ) {
        errors.push(`${manifest.name}: unavailable dependency ${name}@${range}`)
      }
    }
  }
  return errors
}

async function preflight() {
  const errors: string[] = []
  for (const { manifest } of selected) {
    if (manifest.private) errors.push(`${manifest.name} is private`)
    if (!stableVersion.test(manifest.version))
      errors.push(`${manifest.name}: stable release version required`)
    const existing = await registryPackage(manifest.name)
    if (existing?.[manifest.version])
      errors.push(`${manifest.name}@${manifest.version} already exists`)
    errors.push(...(await dependencyErrors(manifest)))
  }
  if (flags.includes('--ci')) {
    const root: { overrides?: Record<string, string> } = await Bun.file('package.json').json()
    for (const [name, source] of Object.entries(root.overrides ?? {})) {
      if (localSource.test(source))
        errors.push(`Clean-runner install blocked: ${name} uses ${source}`)
    }
  }
  if (errors.length > 0) throw new Error(`Release blocked:\n${errors.join('\n')}`)
  console.log(
    `Registry preflight passed: ${selected.map((entry) => entry.manifest.name).join(', ')}`,
  )
}

async function verifiedArtifact(manifest: Manifest, artifacts: Artifact[]) {
  const artifact = artifacts.find(
    (entry) => entry.name === manifest.name && entry.version === manifest.version,
  )
  if (!artifact || artifact.filename !== artifact.filename.split('/').pop()) {
    throw new Error(`Missing or invalid artifact: ${manifest.name}. Run bun run pack first.`)
  }
  const path = join('dist', artifact.filename)
  const hash = createHash('sha256')
    .update(new Uint8Array(await Bun.file(path).arrayBuffer()))
    .digest('hex')
  if (hash !== artifact.sha256) throw new Error(`Artifact checksum mismatch: ${path}`)
  const extraction = Bun.spawn(['tar', '-xOf', path, 'package/package.json'], { stdout: 'pipe' })
  const packed: Manifest = await new Response(extraction.stdout).json()
  if (
    (await extraction.exited) !== 0 ||
    packed.name !== manifest.name ||
    packed.version !== manifest.version
  ) {
    throw new Error(`Artifact identity mismatch: ${path}`)
  }
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies'] as const) {
    if (JSON.stringify(packed[field]) !== JSON.stringify(manifest[field])) {
      throw new Error(`Artifact ${field} differs from source: ${path}`)
    }
  }
  return path
}

async function publishArtifacts(dryRun: boolean) {
  const artifacts: Artifact[] = await Bun.file('dist/artifacts.json').json()
  // Validate the whole selection before the first irreversible registry write.
  const ready = await Promise.all(
    selected.map(({ manifest }) => verifiedArtifact(manifest, artifacts)),
  )
  for (const path of ready) {
    const command = [
      'npm',
      'publish',
      resolve(path),
      '--access',
      'public',
      '--registry',
      registry,
      '--ignore-scripts',
    ]
    if (dryRun) command.push('--dry-run')
    const child = Bun.spawn(command, { stdout: 'inherit', stderr: 'inherit' })
    if ((await child.exited) !== 0)
      throw new Error(`npm publish${dryRun ? ' dry-run' : ''} failed: ${path}`)
  }
}

if (mode === 'preflight') await preflight()
else if (mode === 'dry-run') await publishArtifacts(true)
else {
  if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RELEASE_PUBLISH !== 'true') {
    throw new Error('Publication is restricted to the approved GitHub Actions publish job.')
  }
  await preflight()
  await publishArtifacts(false)
}
