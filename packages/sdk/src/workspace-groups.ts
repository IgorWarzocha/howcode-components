import type { DockLayout } from './workspace-dock.js'
import { projectDockLayout } from './workspace-layout.js'

export type WorkspaceGroup = {
  id: string
  members: string[]
  selected: string
  layout: DockLayout
  weight: number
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
  const find = (id: string) => groups.find((group) => group.id === id || group.members.includes(id))
  const remove = (id: string) => {
    groups = groups.flatMap((group) => {
      const members = group.members.filter((member) => member !== id)
      if (members.length === 0) return []
      return [
        {
          ...group,
          members,
          selected: members.includes(group.selected) ? group.selected : (members[0] ?? ''),
        },
      ]
    })
  }
  return {
    all: () => groups,
    find,
    join(id: string, target: string, layout: DockLayout, whole: boolean) {
      const source = find(id)
      const destination = find(target)
      if (!canJoin(id, target, source, destination, whole)) return undefined
      const members = whole && source ? source.members : [id]
      const selected = whole && source ? source.selected : id
      for (const member of members) remove(member)
      if (destination) {
        groups = groups.map((group) =>
          group.id === destination.id
            ? {
                ...group,
                members: [...group.members, ...members],
                selected,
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
