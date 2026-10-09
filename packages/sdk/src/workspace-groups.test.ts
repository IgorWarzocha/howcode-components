import { describe, expect, it, vi } from 'vitest'
import type { DockLayout } from './workspace-dock.js'
import { createWorkspaceGroups, type WorkspaceGroup } from './workspace-groups.js'

const layout: DockLayout = {
  placement: 'floating',
  sidebarWidth: 480,
  floatingWidth: 700,
  floatingHeight: 500,
  floatingX: 40,
  floatingY: 30,
}
function validPartition(groups: WorkspaceGroup[]) {
  const members = groups.flatMap((group) => group.members)
  const groupIds = new Set(groups.map((group) => group.id))
  return (
    new Set(members).size === members.length &&
    !members.includes('chat') &&
    members.every((member) => !groupIds.has(member)) &&
    groups.every((group) => group.members.includes(group.selected))
  )
}

describe('workspace group membership lifetime', () => {
  it('merges whole partitions without duplicating members or mutating previous snapshots', () => {
    const state = createWorkspaceGroups(vi.fn())
    const source = state.join('a', 'b', layout, false)
    const target = state.join('c', 'd', { ...layout, placement: 'right' }, false)
    expect(source).toBeDefined()
    expect(target).toBeDefined()
    if (!(source && target)) throw new Error('Missing initial partition')
    state.select('b')
    const result = state.join(source.id, 'c', layout, true)
    expect(result?.id).toBe(target.id)
    expect(result?.layout.placement).toBe('right')
    expect(result?.selected).toBe('b')
    expect(source.members).toEqual(['b', 'a'])
    expect(target.members).toEqual(['d', 'c'])
    expect(state.all()).toHaveLength(1)
    expect(validPartition(state.all())).toBe(true)
  })

  it('detaches with inherited geometry and removes selected members without orphan selection', () => {
    const state = createWorkspaceGroups(vi.fn())
    const group = state.join('a', 'b', layout, false)
    if (!group) throw new Error('Missing partition')
    state.join('c', 'a', layout, false)
    state.resize(group.id, { floatingWidth: 800 })
    const detached = state.detach('c')
    expect(detached?.floatingWidth).toBe(800)
    expect(state.find('c')).toBeUndefined()
    state.reorder('a', 'b', false)
    expect(state.find('a')?.members).toEqual(['a', 'b'])
    state.remove('a')
    expect(state.find('b')?.selected).toBe('b')
    expect(validPartition(state.all())).toBe(true)
    state.remove('b')
    expect(state.all()).toEqual([])
  })

  it('keeps Chat and group identities outside member-only mutations', () => {
    const state = createWorkspaceGroups(vi.fn())
    state.join('chat', 'a', layout, false)
    state.join('a', 'chat', layout, false)
    state.join('a', 'a', layout, false)
    expect(state.all()).toEqual([])
    const group = state.join('a', 'b', layout, false)
    if (!group) throw new Error('Missing partition')
    state.join(group.id, 'c', layout, false)
    state.join('a', 'b', layout, false)
    expect(state.reorder(group.id, 'a', false)).toBe(false)
    expect(state.find('a')?.members).toEqual(['b', 'a'])
    expect(state.all()).toHaveLength(1)
    expect(validPartition(state.all())).toBe(true)
  })
})
