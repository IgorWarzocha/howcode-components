import { type KeyboardEvent, type ReactNode, useId, useState } from 'react'
import type { DockPanel } from './workspace-dock-panel.js'
import type { WorkspaceGroup } from './workspace-groups.js'
import { projectSplits, type SplitAxis } from './workspace-splits.js'
import type { SurfacePlacement } from './workspace-surfaces.js'
import { useWorkspaceSurfaceHost } from './workspace-surfaces.js'

function navigate(event: KeyboardEvent<HTMLButtonElement>) {
  const controls = event.currentTarget
    .closest('[role="tablist"]')
    ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
  if (!controls?.length) return
  const index = [...controls].indexOf(event.currentTarget)
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? controls.length - 1
        : event.key === 'ArrowLeft'
          ? (index + controls.length - 1) % controls.length
          : event.key === 'ArrowRight'
            ? (index + 1) % controls.length
            : -1
  if (next < 0) return
  event.preventDefault()
  controls[next]?.focus()
  controls[next]?.click()
}

const placementKeys: Record<string, SurfacePlacement> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'main',
  ArrowDown: 'floating',
}
function keyboardPlacement(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.key === 'Escape') return 'inline'
  if (event.altKey) return placementKeys[event.key]
  return undefined
}

export function WorkspacePanelTabs({
  ids,
  panels,
  selected,
  move,
  main = false,
  toolbar,
  groups,
}: {
  ids: string[]
  panels: DockPanel[]
  selected: string
  move: (id: string, placement: SurfacePlacement) => void
  main?: boolean
  toolbar?: ReactNode
  groups: WorkspaceGroup[]
}) {
  const { host, surfaces } = useWorkspaceSurfaceHost()
  return (
    <div
      className={main ? 'workspace-main-tabs' : 'workspace-group-tabs'}
      role="tablist"
      aria-label={main ? 'Main panels' : 'Grouped panels'}
    >
      {ids.map((id) => {
        const group = groups.find(
          (candidate) => candidate.id === id || candidate.members.includes(id),
        )
        const folded = main && group?.id === id && selected !== id
        const members = group?.id === id && !folded ? group.members : [id]
        const label = (member: string) => {
          if (member === 'chat') return 'Chat'
          if (folded)
            return `${panels.find((panel) => panel.id === group.selected)?.title ?? 'Group'} (${group.members.length})`
          return panels.find((panel) => panel.id === member)?.title ?? member
        }
        const dragHint = folded
          ? 'Select to expand. Drag to move the whole group. Alt + arrows: place group.'
          : 'Drag out to detach; hold over another tab to group. Alt + G: group with next panel. Alt + arrows: detach and place.'
        return (
          <div key={id} className="workspace-tab-cluster" data-workspace-group={group?.id}>
            {members.map((member) => (
              <div
                key={folded ? group.selected : member}
                className="workspace-main-tab"
                role="presentation"
              >
                <button
                  type="button"
                  role="tab"
                  data-workspace-tab={member}
                  onPointerDown={(event) => {
                    if (member !== 'chat') host.startDrag(member, event)
                  }}
                  aria-selected={selected === id && (!group || group.selected === member)}
                  tabIndex={selected === id && (!group || group.selected === member) ? 0 : -1}
                  title={member === 'chat' ? 'Chat is pinned outside groups.' : dragHint}
                  onClick={() => host.selectMain(member)}
                  onKeyDown={(event) => {
                    if (member === 'chat') return navigate(event)
                    if (event.altKey && event.key.toLowerCase() === 'g') {
                      event.preventDefault()
                      host.groupNext(member)
                      return
                    }
                    const placement = keyboardPlacement(event)
                    if (!placement) return navigate(event)
                    event.preventDefault()
                    event.stopPropagation()
                    move(member, placement)
                  }}
                >
                  {label(member)}
                </button>
                {surfaces.find((surface) => surface.id === member)?.actions}
              </div>
            ))}
            {group && group.id === id && !folded ? (
              <WorkspaceGroupArrange group={group} panels={panels} />
            ) : null}
            {group && group.id === id && !folded ? (
              <button
                type="button"
                className="workspace-group-grab"
                aria-label="Move grouped panels"
                title="Drag to move the whole group. Alt + arrows: place group."
                data-workspace-group-handle={id}
                onPointerDown={(event) => host.startDrag(id, event)}
                onKeyDown={(event) => {
                  const placement = event.altKey ? placementKeys[event.key] : undefined
                  if (!placement) return
                  event.preventDefault()
                  move(id, placement)
                }}
              >
                ⋮
              </button>
            ) : null}
          </div>
        )
      })}
      {toolbar}
    </div>
  )
}

function WorkspaceGroupArrange({ group, panels }: { group: WorkspaceGroup; panels: DockPanel[] }) {
  const { host } = useWorkspaceSurfaceHost()
  const [member, setMember] = useState(group.selected)
  const [target, setTarget] = useState(group.members.find((id) => id !== group.selected) ?? '')
  const [axis, setAxis] = useState<SplitAxis>('horizontal')
  const [before, setBefore] = useState(false)
  const menuId = useId()
  const [position, setPosition] = useState({ left: 0, top: 0 })
  const visibleMember = group.members.includes(member) ? member : group.selected
  const visibleTarget = group.members.includes(target)
    ? target
    : (group.members.find((id) => id !== visibleMember) ?? visibleMember)
  const label = (id: string) => panels.find((panel) => panel.id === id)?.title ?? id
  return (
    <div className="workspace-group-arrange">
      <button
        type="button"
        popoverTarget={menuId}
        aria-label="Arrange grouped panels"
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          setPosition({
            left: Math.max(8, Math.min(bounds.left, window.innerWidth - 328)),
            top: Math.max(8, Math.min(bounds.bottom + 8, window.innerHeight - 408)),
          })
        }}
      >
        Arrange
      </button>
      <div id={menuId} popover="auto" className="workspace-group-arrange-menu" style={position}>
        <button
          type="button"
          onClick={() => host.dispatchLayout({ type: 'auto-arrange', groupId: group.id })}
        >
          Auto-arrange
        </button>
        {projectSplits(group.tree).splits.map(({ node }, index) => (
          <label key={node.id}>
            Split {index + 1}
            <select
              aria-label={`Axis for split ${index + 1}`}
              value={node.axis}
              onChange={(event) =>
                host.dispatchLayout({
                  type: 'split-axis',
                  groupId: group.id,
                  splitId: node.id,
                  axis: event.target.value === 'horizontal' ? 'horizontal' : 'vertical',
                })
              }
            >
              <option value="horizontal">Side by side</option>
              <option value="vertical">Stacked</option>
            </select>
          </label>
        ))}
        <label>
          Panel
          <select value={visibleMember} onChange={(event) => setMember(event.target.value)}>
            {group.members.map((id) => (
              <option key={id} value={id}>
                {label(id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Beside
          <select value={visibleTarget} onChange={(event) => setTarget(event.target.value)}>
            {group.members.map((id) => (
              <option key={id} value={id}>
                {label(id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Direction
          <select
            value={axis}
            onChange={(event) =>
              setAxis(event.target.value === 'horizontal' ? 'horizontal' : 'vertical')
            }
          >
            <option value="horizontal">Side by side</option>
            <option value="vertical">Stacked</option>
          </select>
        </label>
        <label>
          Position
          <select
            value={before ? 'before' : 'after'}
            onChange={(event) => setBefore(event.target.value === 'before')}
          >
            <option value="before">Before</option>
            <option value="after">After</option>
          </select>
        </label>
        <button
          type="button"
          disabled={visibleMember === visibleTarget}
          onClick={() =>
            host.dispatchLayout({
              type: 'reorganize',
              id: visibleMember,
              target: visibleTarget,
              axis,
              before,
            })
          }
        >
          Reorganize
        </button>
      </div>
    </div>
  )
}
