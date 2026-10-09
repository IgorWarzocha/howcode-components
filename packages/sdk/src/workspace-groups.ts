import type { DockLayout } from './workspace-dock.js'
import { projectDockLayout } from './workspace-layout.js'
import {
  arrangeSplits,
  insertSplit,
  removeSplitMember,
  type SplitAxis,
  updateSplit,
  visibleSplitTree,
  type WorkspaceSplit,
} from './workspace-splits.js'

export type WorkspaceGroup = {
  id: string
  members: string[]
  selected: string
  layout: DockLayout
  weight: number
  tree: WorkspaceSplit
}
export function visibleWorkspaceGroup(
  group: WorkspaceGroup,
  visible: ReadonlySet<string>,
): WorkspaceGroup | undefined {
  const tree = visibleSplitTree(group.tree, visible)
  if (!tree) return undefined
  const members = group.members.filter((id) => visible.has(id))
  return {
    ...group,
    members,
    tree,
    selected: visible.has(group.selected) ? group.selected : (members[0] ?? ''),
  }
}
function canJoin(
  id: string,
  target: string,
  source: WorkspaceGroup | undefined,
  destination: WorkspaceGroup | undefined,
  whole: boolean,
) {
  if (id === 'chat' || target === 'chat' || id === target) return false
  if (source && source === destination) return false
  return source?.id !== id || whole
}

/** Groups own geometry; member identities and content lifetimes remain unchanged. */
export function createWorkspaceGroups(publish: () => void) {
  let groups: WorkspaceGroup[] = []
  let sequence = 0
  let splitSequence = 0
  const nextSplit = () => `workspace-split-${++splitSequence}`
  const find = (id: string) => groups.find((group) => group.id === id || group.members.includes(id))
  const remove = (id: string) => {
    groups = groups.flatMap((group) => {
      const members = group.members.filter((member) => member !== id)
      const tree = removeSplitMember(group.tree, id)
      if (!tree) return []
      return [
        {
          ...group,
          members,
          tree,
          selected: members.includes(group.selected) ? group.selected : (members[0] ?? ''),
        },
      ]
    })
  }
  return {
    all: () => groups,
    find,
    restore(next: WorkspaceGroup[]) {
      groups = structuredClone(next)
      sequence = Math.max(
        sequence,
        ...next.map((group) => Number(group.id.replace('workspace-group-', '')) || 0),
      )
      const ids = (tree: WorkspaceSplit): number[] =>
        tree.kind === 'leaf'
          ? []
          : [
              Number(tree.id.replace('workspace-split-', '')) || 0,
              ...ids(tree.first),
              ...ids(tree.second),
            ]
      splitSequence = Math.max(splitSequence, ...next.flatMap((group) => ids(group.tree)))
      publish()
    },
    arrange(id: string, axis: SplitAxis = 'horizontal') {
      groups = groups.map((group) =>
        group.id === id ? { ...group, tree: arrangeSplits(group.members, nextSplit, axis) } : group,
      )
      publish()
    },
    split(id: string, splitId: string, patch: { axis?: SplitAxis; ratio?: number }) {
      groups = groups.map((group) =>
        group.id === id ? { ...group, tree: updateSplit(group.tree, splitId, patch) } : group,
      )
      publish()
    },
    reorganize(id: string, target: string, axis: SplitAxis, before: boolean) {
      const group = find(id)
      if (!group || id === target || !group.members.includes(id) || !group.members.includes(target))
        return false
      const remaining = removeSplitMember(group.tree, id)
      if (!remaining) return false
      const tree = insertSplit(
        remaining,
        target,
        { kind: 'leaf', member: id },
        axis,
        before,
        nextSplit(),
      )
      groups = groups.map((item) => (item.id === group.id ? { ...item, tree } : item))
      publish()
      return true
    },
    join(id: string, target: string, layout: DockLayout, whole: boolean) {
      const source = find(id)
      const destination = find(target)
      if (!canJoin(id, target, source, destination, whole)) return undefined
      const incomingGroup = whole ? source : undefined
      const members = incomingGroup?.members ?? [id]
      const selected = incomingGroup?.selected ?? id
      const incoming: WorkspaceSplit = incomingGroup?.tree ?? { kind: 'leaf', member: id }
      const destinationMember = destination?.members.includes(target)
        ? target
        : (destination?.selected ?? target)
      for (const member of members) remove(member)
      if (destination) {
        groups = groups.map((group) =>
          group.id === destination.id
            ? {
                ...group,
                members: [...group.members, ...members],
                selected,
                tree: insertSplit(
                  group.tree,
                  destinationMember,
                  incoming,
                  'horizontal',
                  false,
                  nextSplit(),
                ),
              }
            : group,
        )
      } else {
        groups = [
          ...groups,
          {
            id: `workspace-group-${++sequence}`,
            members: [target, ...members],
            selected,
            layout: projectDockLayout(layout),
            weight: 1,
            tree: insertSplit(
              { kind: 'leaf', member: target },
              target,
              incoming,
              'horizontal',
              false,
              nextSplit(),
            ),
          },
        ]
      }
      publish()
      return find(selected)
    },
    detach(id: string) {
      const group = find(id)
      if (!group) return undefined
      remove(id)
      publish()
      return projectDockLayout(group.layout)
    },
    remove(id: string) {
      remove(id)
      publish()
    },
    select(id: string) {
      groups = groups.map((group) =>
        group.members.includes(id) ? { ...group, selected: id } : group,
      )
      publish()
    },
    resize(id: string, patch: Partial<DockLayout> & { weight?: number }) {
      groups = groups.map((group) =>
        group.id === id
          ? {
              ...group,
              layout: projectDockLayout({ ...group.layout, ...patch }),
              weight: patch.weight ?? group.weight,
            }
          : group,
      )
      publish()
    },
    reorder(id: string, target: string, after: boolean) {
      const group = find(id)
      if (!(group?.members.includes(id) && group.members.includes(target)) || id === target)
        return false
      const members = group.members.filter((member) => member !== id)
      members.splice(members.indexOf(target) + Number(after), 0, id)
      groups = groups.map((item) => (item.id === group.id ? { ...item, members } : item))
      publish()
      return true
    },
  }
}
