import { isAbsolute, relative, resolve, sep } from 'node:path'
import type { AwarenessConfig, DiscoveryRoot, FolderPolicy } from './contracts.js'

export function contains(parent: string, path: string): boolean {
  const suffix = relative(parent, path)
  return suffix === '' || (!isAbsolute(suffix) && suffix !== '..' && !suffix.startsWith(`..${sep}`))
}

export function normaliseRoot(root: DiscoveryRoot): DiscoveryRoot {
  if (!isAbsolute(root.path)) throw new Error('Discovery roots must use absolute paths.')
  const path = resolve(root.path)
  const nested = root.nested.map((entry) => {
    if (isAbsolute(entry.path))
      throw new Error('Nested policy paths must be relative to their root.')
    const target = resolve(path, entry.path)
    if (target === path || !contains(path, target))
      throw new Error('Nested policies must name a folder beneath their root.')
    return { path: relative(path, target), policy: entry.policy }
  })
  if (new Set(nested.map((entry) => entry.path)).size !== nested.length)
    throw new Error('Duplicate nested policy paths.')
  return { ...root, path, nested }
}

const severity: Record<FolderPolicy, number> = {
  normal: 0,
  'observation-only': 1,
  'off-limits': 2,
}
const guidance: Record<FolderPolicy, string> = {
  'off-limits':
    'Excluded from discovery and attention by this feature. This is not a filesystem sandbox.',
  'observation-only':
    'Information only. Do not suggest or initiate extra work. Direct human requests remain valid.',
  normal: 'Standing instructions apply. Inactivity alone is not a reason to create work.',
}

/** Restrictions accumulate: a nested or overlapping root cannot erase a parent's caution. */
export function folderIntent(config: AwarenessConfig, path: string | null, workspaceId?: string) {
  const matching = path ? config.roots.filter((root) => contains(root.path, path)) : []
  const selected = matching.sort((a, b) => b.path.length - a.path.length)[0]
  const policies = matching.flatMap((root) => [
    root.policy,
    ...root.nested
      .filter((entry) => path !== null && contains(resolve(root.path, entry.path), path))
      .map((entry) => entry.policy),
  ])
  const policy = policies.reduce<FolderPolicy>(
    (current, next) => (severity[next] > severity[current] ? next : current),
    'normal',
  )
  return {
    root: selected?.path ?? null,
    role: selected?.role ?? '',
    priority: selected?.priority ?? 0,
    policy,
    comment: config.comments.find((entry) => entry.workspaceId === workspaceId)?.text ?? '',
    guidance: guidance[policy],
  }
}
