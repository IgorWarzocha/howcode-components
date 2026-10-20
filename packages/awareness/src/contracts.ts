export type FolderPolicy = 'normal' | 'observation-only' | 'off-limits'
export type DiscoveryRoot = {
  path: string
  role: string
  priority: number
  policy: FolderPolicy
  nested: { path: string; policy: FolderPolicy }[]
}
export type AwarenessConfig = {
  version: 1
  revision: number
  roots: DiscoveryRoot[]
  comments: { workspaceId: string; text: string }[]
}
export type DiscoveryCandidate = {
  path: string
  name: string
  root: string
  role: string
  priority: number
  policy: FolderPolicy
}
export type DiscoveryResult = {
  candidates: DiscoveryCandidate[]
  truncated: boolean
  issues: { path: string; message: string }[]
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected an object.')
  return value as Record<string, unknown>
}
export function fields(value: Record<string, unknown>, allowed: readonly string[]) {
  for (const key of Object.keys(value))
    if (!allowed.includes(key)) throw new Error(`Unknown field: ${key}.`)
}
export function string(value: unknown, label: string, empty = false): string {
  if (typeof value !== 'string' || !(empty || value.trim()) || value.length > 2000)
    throw new Error(`Invalid ${label}.`)
  return value.trim()
}
export function integer(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max)
    throw new Error(`Invalid ${label}: expected ${min} to ${max}.`)
  return value
}
export function policy(value: unknown): FolderPolicy {
  if (value !== 'normal' && value !== 'observation-only' && value !== 'off-limits')
    throw new Error('Expected normal, observation-only or off-limits policy.')
  return value
}
export function decodeRoot(value: unknown): DiscoveryRoot {
  const input = object(value)
  fields(input, ['path', 'role', 'priority', 'policy', 'nested'])
  if (!Array.isArray(input.nested) || input.nested.length > 100)
    throw new Error('Expected up to 100 nested folder policies.')
  return {
    path: string(input.path, 'root path'),
    role: string(input.role, 'role', true),
    priority: integer(input.priority, 'priority', -100, 100),
    policy: policy(input.policy),
    nested: input.nested.map((entry) => {
      const nested = object(entry)
      fields(nested, ['path', 'policy'])
      return { path: string(nested.path, 'nested path'), policy: policy(nested.policy) }
    }),
  }
}
export function decodeConfig(value: unknown): AwarenessConfig {
  const input = object(value)
  fields(input, ['version', 'revision', 'roots', 'comments'])
  if (input.version !== 1) throw new Error('Unsupported awareness configuration version.')
  if (!Array.isArray(input.roots) || input.roots.length > 50)
    throw new Error('Expected up to 50 discovery roots.')
  if (!Array.isArray(input.comments)) throw new Error('Expected workspace comments.')
  const roots = input.roots.map(decodeRoot)
  const comments = input.comments.map((entry) => {
    const comment = object(entry)
    fields(comment, ['workspaceId', 'text'])
    return {
      workspaceId: string(comment.workspaceId, 'workspace'),
      text: string(comment.text, 'comment', true),
    }
  })
  if (new Set(roots.map((root) => root.path)).size !== roots.length)
    throw new Error('Duplicate discovery roots.')
  if (new Set(comments.map((comment) => comment.workspaceId)).size !== comments.length)
    throw new Error('Duplicate workspace comments.')
  return {
    version: 1,
    revision: integer(input.revision, 'revision', 0, Number.MAX_SAFE_INTEGER),
    roots,
    comments,
  }
}

export function decodeDiscovery(value: unknown): DiscoveryResult {
  const input = object(value)
  if (
    !(Array.isArray(input.candidates) && Array.isArray(input.issues)) ||
    typeof input.truncated !== 'boolean'
  )
    throw new Error('Invalid discovery result.')
  return {
    truncated: input.truncated,
    candidates: input.candidates.map((entry) => {
      const candidate = object(entry)
      return {
        path: string(candidate.path, 'candidate path'),
        name: string(candidate.name, 'candidate name'),
        root: string(candidate.root, 'candidate root'),
        role: string(candidate.role, 'role', true),
        priority: integer(candidate.priority, 'priority', -100, 100),
        policy: policy(candidate.policy),
      }
    }),
    issues: input.issues.map((entry) => {
      const issue = object(entry)
      return { path: string(issue.path, 'issue path'), message: string(issue.message, 'issue') }
    }),
  }
}
