export type SplitAxis = 'horizontal' | 'vertical'
export type WorkspaceSplit =
  | { kind: 'leaf'; member: string }
  | {
      kind: 'split'
      id: string
      axis: SplitAxis
      ratio: number
      first: WorkspaceSplit
      second: WorkspaceSplit
    }
export type SplitBounds = { x: number; y: number; width: number; height: number }
export const fullSplitBounds: SplitBounds = { x: 0, y: 0, width: 1, height: 1 }

export function splitMembers(tree: WorkspaceSplit): string[] {
  return tree.kind === 'leaf'
    ? [tree.member]
    : [...splitMembers(tree.first), ...splitMembers(tree.second)]
}

export function removeSplitMember(
  tree: WorkspaceSplit,
  member: string,
): WorkspaceSplit | undefined {
  if (tree.kind === 'leaf') return tree.member === member ? undefined : tree
  const first = removeSplitMember(tree.first, member)
  const second = removeSplitMember(tree.second, member)
  return first && second ? { ...tree, first, second } : (first ?? second)
}

/** Visibility collapses missing branches without changing the saved arrangement. */
export function visibleSplitTree(
  tree: WorkspaceSplit,
  visible: ReadonlySet<string>,
): WorkspaceSplit | undefined {
  if (tree.kind === 'leaf') return visible.has(tree.member) ? tree : undefined
  const first = visibleSplitTree(tree.first, visible),
    second = visibleSplitTree(tree.second, visible)
  return first && second ? { ...tree, first, second } : (first ?? second)
}

export function insertSplit(
  tree: WorkspaceSplit,
  target: string,
  incoming: WorkspaceSplit,
  axis: SplitAxis,
  before: boolean,
  id: string,
): WorkspaceSplit {
  if (tree.kind === 'leaf') {
    if (tree.member !== target) return tree
    return {
      kind: 'split',
      id,
      axis,
      ratio: 0.5,
      first: before ? incoming : tree,
      second: before ? tree : incoming,
    }
  }
  return {
    ...tree,
    first: insertSplit(tree.first, target, incoming, axis, before, id),
    second: insertSplit(tree.second, target, incoming, axis, before, id),
  }
}

export function updateSplit(
  tree: WorkspaceSplit,
  id: string,
  patch: { axis?: SplitAxis; ratio?: number },
): WorkspaceSplit {
  if (tree.kind === 'leaf') return tree
  return tree.id === id
    ? {
        ...tree,
        ...patch,
        ratio: patch.ratio === undefined ? tree.ratio : Math.max(0.1, Math.min(0.9, patch.ratio)),
      }
    : {
        ...tree,
        first: updateSplit(tree.first, id, patch),
        second: updateSplit(tree.second, id, patch),
      }
}

export function arrangeSplits(
  members: string[],
  nextId: () => string,
  axis: SplitAxis = 'horizontal',
): WorkspaceSplit {
  const member = members[0]
  if (!member) throw new Error('A split must have a member.')
  if (members.length === 1) return { kind: 'leaf', member }
  const middle = Math.ceil(members.length / 2)
  return {
    kind: 'split',
    id: nextId(),
    axis,
    ratio: middle / members.length,
    first: arrangeSplits(
      members.slice(0, middle),
      nextId,
      axis === 'horizontal' ? 'vertical' : 'horizontal',
    ),
    second: arrangeSplits(
      members.slice(middle),
      nextId,
      axis === 'horizontal' ? 'vertical' : 'horizontal',
    ),
  }
}

/** Fractions are projected against the live outer frame, never a content container. */
export function projectSplits(
  tree: WorkspaceSplit,
  bounds: SplitBounds = fullSplitBounds,
): {
  members: Map<string, SplitBounds>
  splits: { node: Extract<WorkspaceSplit, { kind: 'split' }>; bounds: SplitBounds }[]
} {
  if (tree.kind === 'leaf') return { members: new Map([[tree.member, bounds]]), splits: [] }
  const horizontal = tree.axis === 'horizontal'
  const first = {
    ...bounds,
    width: horizontal ? bounds.width * tree.ratio : bounds.width,
    height: horizontal ? bounds.height : bounds.height * tree.ratio,
  }
  const second = {
    x: bounds.x + (horizontal ? first.width : 0),
    y: bounds.y + (horizontal ? 0 : first.height),
    width: horizontal ? bounds.width - first.width : bounds.width,
    height: horizontal ? bounds.height : bounds.height - first.height,
  }
  const a = projectSplits(tree.first, first),
    b = projectSplits(tree.second, second)
  return {
    members: new Map([...a.members, ...b.members]),
    splits: [{ node: tree, bounds }, ...a.splits, ...b.splits],
  }
}
