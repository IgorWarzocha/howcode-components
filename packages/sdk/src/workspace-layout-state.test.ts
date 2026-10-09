import { describe, expect, it } from 'vitest'
import { visibleWorkspaceGroup } from './workspace-groups.js'
import {
  applyWorkspaceLayoutOperation as apply,
  createWorkspaceLayoutSnapshot,
  parseWorkspaceLayoutOperation,
  parseWorkspaceLayoutSnapshot,
  type WorkspaceLayoutSnapshot,
} from './workspace-layout-state.js'
import { projectSplits, type SplitBounds, splitMembers } from './workspace-splits.js'

function initial(): WorkspaceLayoutSnapshot {
  return {
    ...createWorkspaceLayoutSnapshot(),
    panels: ['a', 'b', 'c', 'd'].map((id) => ({
      id,
      title: id,
      weight: 1,
      layout: {
        placement: 'main',
        sidebarWidth: 480,
        floatingWidth: 700,
        floatingHeight: 500,
        floatingX: 50,
        floatingY: 30,
      },
    })),
    orders: { main: ['a', 'b', 'c', 'd'], left: [], right: [], floating: [] },
  }
}
function tileRectangles(rectangles: SplitBounds[]) {
  if (Math.abs(rectangles.reduce((sum, box) => sum + box.width * box.height, 0) - 1) > 1e-10)
    return false
  return rectangles.every((a, index) =>
    rectangles
      .slice(index + 1)
      .every(
        (b) =>
          Math.min(a.x + a.width, b.x + b.width) <= Math.max(a.x, b.x) + 1e-10 ||
          Math.min(a.y + a.height, b.y + b.height) <= Math.max(a.y, b.y) + 1e-10,
      ),
  )
}
function validPartition(state: WorkspaceLayoutSnapshot) {
  const members = state.groups.flatMap((group) => group.members)
  if (new Set(members).size !== members.length) return false
  for (const group of state.groups) {
    const leaves = splitMembers(group.tree)
    if (leaves.length !== group.members.length || leaves.some((id) => !group.members.includes(id)))
      return false
    const rectangles = [...projectSplits(group.tree).members.values()]
    if (!tileRectangles(rectangles)) return false
  }
  return true
}

describe('serialized workspace layout contracts', () => {
  it('collapses absent member branches for visibility while preserving their exact saved slots', () => {
    let state = apply(initial(), { type: 'group', id: 'a', target: 'b' })
    state = apply(state, { type: 'group', id: 'c', target: 'a' })
    const group = state.groups[0]
    if (!group) throw new Error('Missing group')
    const original = structuredClone(group)
    const projected = visibleWorkspaceGroup(group, new Set(['a', 'b']))
    if (!projected) throw new Error('Missing visible group')
    expect(projected.members).toEqual(['b', 'a'])
    expect(projected.selected).toBe('b')
    expect(projectSplits(projected.tree).members.get('a')).toMatchObject({ width: 0.5, height: 1 })
    const single = visibleWorkspaceGroup(group, new Set(['a']))
    if (!single) throw new Error('Missing single-member projection')
    expect(projectSplits(single.tree).members.get('a')).toEqual({ x: 0, y: 0, width: 1, height: 1 })
    expect(projectSplits(single.tree).splits).toEqual([])
    expect(visibleWorkspaceGroup(group, new Set())).toBeUndefined()
    expect(group).toEqual(original)
    expect(visibleWorkspaceGroup(group, new Set(group.members))).toEqual(original)
  })
  it('preserves identities, partitions and old snapshots across merge, nested reorganization, resize and detach', () => {
    const original = initial()
    let state = apply(original, { type: 'group', id: 'a', target: 'b' })
    state = apply(state, { type: 'group', id: 'c', target: 'd' })
    const source = state.groups[0],
      destination = state.groups[1]
    if (!(source && destination)) throw new Error('Missing groups')
    state = apply(state, { type: 'group', id: source.id, target: 'd', whole: true })
    state = apply(state, {
      type: 'reorganize',
      id: 'a',
      target: 'c',
      axis: 'vertical',
      before: true,
    })
    expect(validPartition(state)).toBe(true)
    const group = state.groups[0]
    if (group?.tree.kind !== 'split') throw new Error('Missing split')
    state = apply(state, {
      type: 'resize-split',
      groupId: group.id,
      splitId: group.tree.id,
      ratio: 0.3,
    })
    state = apply(state, {
      type: 'move',
      id: group.id,
      placement: 'floating',
      point: { x: 0.2, y: 0.4 },
    })
    state = apply(state, { type: 'detach', id: 'a', placement: 'right' })
    expect(state.panels.find((panel) => panel.id === 'a')?.layout).toMatchObject({
      placement: 'right',
      floatingX: 20,
      floatingY: 40,
    })
    expect(original.groups).toEqual([])
    expect(original.panels.map((panel) => panel.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(state.panels.map((panel) => panel.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(validPartition(state)).toBe(true)
    expect(parseWorkspaceLayoutSnapshot(JSON.parse(JSON.stringify(state)))).toEqual(state)
    state = apply(state, { type: 'auto-arrange', groupId: group.id })
    expect(validPartition(state)).toBe(true)
  })

  it('rejects malformed trees, identity collisions, Chat grouping, invalid geometry and unknown operations', () => {
    const state = apply(initial(), { type: 'group', id: 'a', target: 'b' })
    const malformed = structuredClone(state)
    const group = malformed.groups[0]
    if (!group) throw new Error('Missing group')
    group.tree = { kind: 'leaf', member: 'a' }
    expect(() => parseWorkspaceLayoutSnapshot(malformed)).toThrow()
    expect(() =>
      parseWorkspaceLayoutSnapshot({ ...state, panels: [...state.panels, state.panels[0]] }),
    ).toThrow()
    expect(() => apply(state, { type: 'group', id: 'chat', target: 'a' })).toThrow()
    expect(() => apply(state, { type: 'focus', id: 'missing' })).toThrow()
    expect(() =>
      parseWorkspaceLayoutOperation({
        type: 'resize',
        id: 'a',
        patch: { floatingWidth: Number.NaN },
      }),
    ).toThrow()
    expect(() =>
      parseWorkspaceLayoutOperation({
        type: 'resize-split',
        groupId: group.id,
        splitId: 'x',
        ratio: 1,
      }),
    ).toThrow()
    expect(() => parseWorkspaceLayoutSnapshot({ ...state, version: 2 })).toThrow()
    expect(() => parseWorkspaceLayoutOperation({ type: 'click-dom', selector: 'body' })).toThrow()
  })

  it('keeps saved absent panel intentions and projects only explicit public fields', () => {
    const state = initial()
    const data = {
      ...state,
      internal: 'secret',
      panels: state.panels.map((panel) => ({ ...panel, anchor: 'DOM', content: 'private' })),
    }
    const parsed = parseWorkspaceLayoutSnapshot(data)
    expect(parsed).toEqual(state)
    expect(apply(parsed, { type: 'focus', id: 'a' }).activeMain).toBe('a')
    expect(apply(parsed, { type: 'move', id: 'b', placement: 'left' }).panels).toHaveLength(4)
  })
})
