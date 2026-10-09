import type { DockLayout } from './workspace-dock.js'
import { createWorkspaceGroups, type WorkspaceGroup } from './workspace-groups.js'
import { projectDockLayout } from './workspace-layout.js'
import { type SplitAxis, splitMembers, type WorkspaceSplit } from './workspace-splits.js'

export type WorkspacePanelLayout = Omit<DockLayout, 'placement'> & {
  placement: DockLayout['placement'] | 'inline'
}
export type WorkspaceLayoutSnapshot = {
  version: 1
  panels: { id: string; title: string; layout: WorkspacePanelLayout; weight: number }[]
  groups: WorkspaceGroup[]
  activeMain: string
  orders: { main: string[]; left: string[]; right: string[]; floating: string[] }
  sidebarWidths: { left: number; right: number }
}
export type WorkspaceLayoutOperation =
  | { type: 'focus'; id: string }
  | {
      type: 'move'
      id: string
      placement: WorkspacePanelLayout['placement']
      point?: { x: number; y: number }
    }
  | { type: 'group'; id: string; target: string; whole?: boolean }
  | { type: 'detach'; id: string; placement: WorkspacePanelLayout['placement'] }
  | { type: 'split-axis'; groupId: string; splitId: string; axis: SplitAxis }
  | { type: 'resize-split'; groupId: string; splitId: string; ratio: number }
  | { type: 'reorganize'; id: string; target: string; axis: SplitAxis; before: boolean }
  | { type: 'auto-arrange'; groupId: string; axis?: SplitAxis }
  | {
      type: 'resize'
      id: string
      patch: Partial<Omit<WorkspacePanelLayout, 'placement'>> & { weight?: number }
    }
  | { type: 'sidebar-width'; side: 'left' | 'right'; width: number }

export function createWorkspaceLayoutSnapshot(): WorkspaceLayoutSnapshot {
  return {
    version: 1,
    panels: [],
    groups: [],
    activeMain: 'chat',
    orders: { main: [], left: [], right: [], floating: [] },
    sidebarWidths: { left: 480, right: 480 },
  }
}
const fail = (message: string): never => {
  throw new Error(`Invalid workspace layout: ${message}`)
}
const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : fail('expected object')
const string = (value: unknown): string =>
  typeof value === 'string' && value.length > 0 && value.length <= 512
    ? value
    : fail('expected identifier or title')
const number = (value: unknown, min: number, max = 100000): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : fail('number out of range')
const boolean = (value: unknown): boolean =>
  typeof value === 'boolean' ? value : fail('expected boolean')
const array = (value: unknown): unknown[] =>
  Array.isArray(value) && value.length <= 1024 ? value : fail('expected bounded array')
const unique = (values: string[]) => new Set(values).size === values.length || fail('duplicate IDs')
const axis = (value: unknown): SplitAxis =>
  value === 'horizontal' || value === 'vertical' ? value : fail('split axis')
const placement = (value: unknown): WorkspacePanelLayout['placement'] =>
  value === 'inline' ||
  value === 'main' ||
  value === 'left' ||
  value === 'right' ||
  value === 'floating'
    ? value
    : fail('placement')
function geometry(value: unknown): WorkspacePanelLayout {
  const data = object(value)
  return {
    placement: placement(data.placement),
    sidebarWidth: number(data.sidebarWidth, 1),
    floatingWidth: number(data.floatingWidth, 1),
    floatingHeight: number(data.floatingHeight, 1),
    floatingX: number(data.floatingX, 0, 100),
    floatingY: number(data.floatingY, 0, 100),
  }
}
function parseSplitTree(value: unknown, ids: Set<string>, depth = 0): WorkspaceSplit {
  if (depth > 64) fail('split tree too deep')
  const data = object(value)
  if (data.kind === 'leaf') return { kind: 'leaf', member: string(data.member) }
  if (data.kind !== 'split') return fail('split kind')
  const id = string(data.id)
  if (ids.has(id)) fail('duplicate split ID')
  if (ids.size >= 1024) fail('too many splits')
  ids.add(id)
  return {
    kind: 'split',
    id,
    axis: axis(data.axis),
    ratio: number(data.ratio, 0.1, 0.9),
    first: parseSplitTree(data.first, ids, depth + 1),
    second: parseSplitTree(data.second, ids, depth + 1),
  }
}

/** Copies only public data; safe to use from stock Node and renderer code. */
export function parseWorkspaceLayoutSnapshot(input: unknown): WorkspaceLayoutSnapshot {
  const data = object(input)
  if (data.version !== 1) fail('unsupported version')
  const panels = array(data.panels).map((value) => {
    const panel = object(value)
    return {
      id: string(panel.id),
      title: string(panel.title),
      layout: geometry(panel.layout),
      weight: number(panel.weight, 0.001),
    }
  })
  unique(panels.map((panel) => panel.id))
  if (panels.some((panel) => panel.id === 'chat')) fail('Chat is pinned')
  const memberIds = new Set<string>()
  const splitIds = new Set<string>()
  const groups = array(data.groups).map((value): WorkspaceGroup => {
    const group = object(value),
      layout = geometry(group.layout)
    if (layout.placement === 'inline') return fail('group cannot be inline')
    const members = array(group.members).map(string)
    if (members.length === 0) fail('empty group')
    unique(members)
    for (const id of members) {
      if (id === 'chat' || memberIds.has(id) || !panels.some((panel) => panel.id === id))
        fail('invalid group member')
      memberIds.add(id)
    }
    const selected = string(group.selected),
      splitTree = parseSplitTree(group.tree, splitIds)
    const leaves = splitMembers(splitTree)
    unique(leaves)
    if (
      !members.includes(selected) ||
      leaves.length !== members.length ||
      leaves.some((id) => !members.includes(id))
    )
      fail('group tree/selection disagrees with members')
    return {
      id: string(group.id),
      members,
      selected,
      layout: { ...layout, placement: layout.placement },
      weight: number(group.weight, 0.001),
      tree: splitTree,
    }
  })
  unique(groups.map((group) => group.id))
  if (groups.some((group) => group.id === 'chat' || panels.some((panel) => panel.id === group.id)))
    fail('group identity collision')
  const outer = new Set([
    ...panels.filter((panel) => !memberIds.has(panel.id)).map((panel) => panel.id),
    ...groups.map((group) => group.id),
  ])
  const ordersData = object(data.orders)
  const order = (key: 'main' | 'left' | 'right' | 'floating') => {
    const ids = array(ordersData[key]).map(string)
    unique(ids)
    if (ids.some((id) => !outer.has(id))) fail('unknown outer order ID')
    return ids
  }
  const activeMain = string(data.activeMain)
  if (activeMain !== 'chat' && !outer.has(activeMain)) fail('unknown active panel')
  const widths = object(data.sidebarWidths)
  return {
    version: 1,
    panels,
    groups,
    activeMain,
    orders: {
      main: order('main'),
      left: order('left'),
      right: order('right'),
      floating: order('floating'),
    },
    sidebarWidths: { left: number(widths.left, 1), right: number(widths.right, 1) },
  }
}

function parsePoint(value: unknown) {
  const point = object(value)
  return { x: number(point.x, 0, 1), y: number(point.y, 0, 1) }
}
function parseResizePatch(
  value: unknown,
): Extract<WorkspaceLayoutOperation, { type: 'resize' }>['patch'] {
  const raw = object(value),
    patch: Extract<WorkspaceLayoutOperation, { type: 'resize' }>['patch'] = {}
  for (const key of [
    'sidebarWidth',
    'floatingWidth',
    'floatingHeight',
    'floatingX',
    'floatingY',
    'weight',
  ] as const) {
    const coordinate = key === 'floatingX' || key === 'floatingY'
    if (raw[key] !== undefined)
      patch[key] = number(raw[key], coordinate ? 0 : 0.001, coordinate ? 100 : 100000)
  }
  if (Object.keys(patch).length === 0) fail('empty resize')
  return patch
}
export function parseWorkspaceLayoutOperation(value: unknown): WorkspaceLayoutOperation {
  const data = object(value),
    type = data.type
  switch (type) {
    case 'focus':
      return { type, id: string(data.id) }
    case 'move': {
      return {
        type,
        id: string(data.id),
        placement: placement(data.placement),
        ...(data.point === undefined ? {} : { point: parsePoint(data.point) }),
      }
    }
    case 'detach':
      return { type, id: string(data.id), placement: placement(data.placement) }
    case 'group':
      return {
        type,
        id: string(data.id),
        target: string(data.target),
        ...(data.whole === undefined ? {} : { whole: boolean(data.whole) }),
      }
    case 'split-axis':
      return {
        type,
        groupId: string(data.groupId),
        splitId: string(data.splitId),
        axis: axis(data.axis),
      }
    case 'resize-split':
      return {
        type,
        groupId: string(data.groupId),
        splitId: string(data.splitId),
        ratio: number(data.ratio, 0.1, 0.9),
      }
    case 'reorganize':
      return {
        type,
        id: string(data.id),
        target: string(data.target),
        axis: axis(data.axis),
        before: boolean(data.before),
      }
    case 'auto-arrange':
      return {
        type,
        groupId: string(data.groupId),
        ...(data.axis === undefined ? {} : { axis: axis(data.axis) }),
      }
    case 'sidebar-width':
      return {
        type,
        side: data.side === 'left' || data.side === 'right' ? data.side : fail('sidebar'),
        width: number(data.width, 1),
      }
    case 'resize':
      return { type, id: string(data.id), patch: parseResizePatch(data.patch) }
    default:
      return fail('unknown operation')
  }
}

function floatingPoint(point: { x: number; y: number } | undefined) {
  return point ? { floatingX: point.x * 100, floatingY: point.y * 100 } : {}
}
function createLayoutOperations(state: WorkspaceLayoutSnapshot) {
  const groups = createWorkspaceGroups(() => {
    /* Pure transitions publish only their returned snapshot. */
  })
  groups.restore(state.groups)
  const findPanel = (id: string) =>
    state.panels.find((panel) => panel.id === id) ?? fail(`unknown panel ${id}`)
  const outer = (id: string) => groups.find(id) ?? findPanel(id)
  const place = (id: string, next: WorkspacePanelLayout['placement']) => {
    for (const key of ['main', 'left', 'right', 'floating'] as const)
      state.orders[key] = state.orders[key].filter((item) => item !== id)
    if (next !== 'inline') state.orders[next].push(id)
    if (next === 'main') state.activeMain = id
    else if (state.activeMain === id) state.activeMain = 'chat'
  }
  return {
    groups,
    focus(op: Extract<WorkspaceLayoutOperation, { type: 'focus' }>) {
      if (op.id === 'chat') {
        state.activeMain = 'chat'
        return
      }
      const owner = outer(op.id)
      groups.select(op.id)
      if (owner.layout.placement === 'main') state.activeMain = owner.id
      if (owner.layout.placement === 'floating') place(owner.id, 'floating')
    },
    move(op: Extract<WorkspaceLayoutOperation, { type: 'move' | 'detach' }>) {
      if (op.id === 'chat') fail('Chat is pinned')
      const position = floatingPoint(op.type === 'move' ? op.point : undefined)
      const group = groups.find(op.id)
      if (group?.id === op.id) {
        if (op.type === 'detach') return fail('detach requires member ID')
        const next = op.placement === 'inline' ? 'floating' : op.placement
        groups.resize(op.id, {
          placement: next,
          ...position,
        })
        place(op.id, next)
        return
      }
      const item = findPanel(op.id),
        previous = groups.detach(op.id)
      item.layout = {
        ...item.layout,
        ...(previous ? projectDockLayout(previous) : {}),
        placement: op.placement,
        ...position,
      }
      place(op.id, op.placement)
    },
    group(op: Extract<WorkspaceLayoutOperation, { type: 'group' }>) {
      if (op.id === 'chat' || op.target === 'chat') fail('Chat is pinned')
      outer(op.id)
      const destination = outer(op.target),
        layout = destination.layout
      const targetId = destination.id
      const sourceId = groups.find(op.id)?.id
      const group = groups.join(
        op.id,
        op.target,
        { ...layout, placement: layout.placement === 'inline' ? 'floating' : layout.placement },
        op.whole ?? false,
      )
      if (!group) return fail('cannot group these panels')
      const removed = new Set([...group.members, ...(op.whole && sourceId ? [sourceId] : [])])
      for (const key of ['main', 'left', 'right', 'floating'] as const)
        state.orders[key] = state.orders[key]
          .map((id) => (id === targetId ? group.id : id))
          .filter((id) => !removed.has(id))
      place(group.id, group.layout.placement)
    },
    arrange(op: Extract<WorkspaceLayoutOperation, { type: 'auto-arrange' }>) {
      if (groups.find(op.groupId)?.id !== op.groupId) fail('unknown group')
      groups.arrange(op.groupId, op.axis)
    },
    split(op: Extract<WorkspaceLayoutOperation, { type: 'split-axis' | 'resize-split' }>) {
      const group = groups.find(op.groupId)
      const has = (tree: WorkspaceSplit): boolean =>
        tree.kind === 'split' && (tree.id === op.splitId || has(tree.first) || has(tree.second))
      if (!group || group.id !== op.groupId || !has(group.tree)) fail('unknown split')
      groups.split(
        op.groupId,
        op.splitId,
        op.type === 'split-axis' ? { axis: op.axis } : { ratio: op.ratio },
      )
    },
    reorganize(op: Extract<WorkspaceLayoutOperation, { type: 'reorganize' }>) {
      if (!groups.reorganize(op.id, op.target, op.axis, op.before))
        fail('reorganize requires distinct members of one group')
    },
    resize(op: Extract<WorkspaceLayoutOperation, { type: 'resize' }>) {
      const owner = outer(op.id)
      if (groups.find(op.id)?.id === op.id) groups.resize(op.id, op.patch)
      else {
        const { weight, ...layout } = op.patch
        owner.layout = { ...owner.layout, ...layout }
        if (weight !== undefined) owner.weight = weight
      }
    },
  }
}

/** The same semantic rules serve GUI intents and persisted agent operations. */
export function applyWorkspaceLayoutOperation(
  input: WorkspaceLayoutSnapshot,
  operation: WorkspaceLayoutOperation,
): WorkspaceLayoutSnapshot {
  const state = parseWorkspaceLayoutSnapshot(input),
    op = parseWorkspaceLayoutOperation(operation)
  const transitions = createLayoutOperations(state),
    groups = transitions.groups
  switch (op.type) {
    case 'focus':
      transitions.focus(op)
      break
    case 'move':
    case 'detach':
      transitions.move(op)
      break
    case 'group':
      transitions.group(op)
      break
    case 'auto-arrange':
      transitions.arrange(op)
      break
    case 'split-axis':
    case 'resize-split':
      transitions.split(op)
      break
    case 'reorganize':
      transitions.reorganize(op)
      break
    case 'resize':
      transitions.resize(op)
      break
    case 'sidebar-width':
      state.sidebarWidths[op.side] = op.width
      break
    default:
      return fail('unknown operation')
  }
  state.groups = groups.all()
  const outerIds = new Set([
    ...state.panels.filter((panel) => !groups.find(panel.id)).map((panel) => panel.id),
    ...state.groups.map((group) => group.id),
  ])
  for (const key of ['main', 'left', 'right', 'floating'] as const)
    state.orders[key] = state.orders[key].filter((id) => outerIds.has(id))
  if (state.activeMain !== 'chat' && !outerIds.has(state.activeMain)) state.activeMain = 'chat'
  return parseWorkspaceLayoutSnapshot(state)
}
