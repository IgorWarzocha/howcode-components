import { opendir, realpath, stat } from 'node:fs/promises'
import { basename, isAbsolute, join } from 'node:path'
import type { AwarenessConfig, DiscoveryResult } from './contracts.js'
import { contains, folderIntent } from './folder-intent.js'

export async function enrolledPath(config: AwarenessConfig, rootPath: string, path: string) {
  if (!isAbsolute(path)) throw new Error('Choose an absolute workspace path.')
  const root = config.roots.find((entry) => entry.path === rootPath)
  if (!root) throw new Error('Choose a configured discovery root.')
  const canonicalRoot = await realpath(root.path)
  if (canonicalRoot !== root.path)
    throw new Error(
      'Root location changed. Explicitly save its current canonical path before scanning.',
    )
  const canonical = await realpath(path)
  if (!contains(canonicalRoot, canonical) || canonicalRoot === canonical)
    throw new Error('Choose a directory beneath the selected root.')
  // Check both names so a symlink cannot hide an excluded path, even for explicit enrolment.
  if (
    folderIntent(config, path).policy === 'off-limits' ||
    folderIntent(config, canonical).policy === 'off-limits'
  )
    throw new Error('This folder is off limits for workspace discovery and enrolment.')
  if (!(await stat(canonical)).isDirectory()) throw new Error('Workspace path must be a directory.')
  return canonical
}

/** Explicit, bounded scan only. No watchers, symlink traversal or workspace creation. */
export async function discover(
  config: AwarenessConfig,
  rootPath: string,
  maxDepth: number,
  enrolled: ReadonlySet<string>,
): Promise<DiscoveryResult> {
  const root = config.roots.find((entry) => entry.path === rootPath)
  if (!root) throw new Error('Choose a configured discovery root.')
  if ((await realpath(root.path)) !== root.path)
    throw new Error('Root location changed. Save its current canonical path before scanning.')
  const result: DiscoveryResult = { candidates: [], truncated: false, issues: [] }
  if (folderIntent(config, root.path).policy === 'off-limits') return result
  const scan = { result, pending: [{ path: root.path, depth: 0 }], visited: 0 }
  while (scan.pending.length > 0 && !result.truncated) {
    const current = scan.pending.shift()
    if (!current) break
    try {
      await scanDirectory(config, root.path, maxDepth, enrolled, current, scan)
    } catch (error) {
      result.issues.push({
        path: current.path,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
  result.candidates.sort((a, b) => b.priority - a.priority || a.path.localeCompare(b.path))
  return result
}

type Scan = {
  result: DiscoveryResult
  pending: { path: string; depth: number }[]
  visited: number
}
async function scanDirectory(
  config: AwarenessConfig,
  root: string,
  maxDepth: number,
  enrolled: ReadonlySet<string>,
  current: { path: string; depth: number },
  scan: Scan,
) {
  const directory = await opendir(current.path)
  for await (const entry of directory) {
    scan.visited += 1
    if (scan.visited > 2000 || scan.result.candidates.length >= 100) {
      scan.result.truncated = true
      break
    }
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules')
      continue
    const path = join(current.path, entry.name)
    const intent = folderIntent(config, path)
    if (intent.policy === 'off-limits') continue
    if (!enrolled.has(path))
      scan.result.candidates.push({
        path,
        name: basename(path),
        root,
        role: intent.role,
        priority: intent.priority,
        policy: intent.policy,
      })
    if (current.depth + 1 < maxDepth) scan.pending.push({ path, depth: current.depth + 1 })
  }
}
