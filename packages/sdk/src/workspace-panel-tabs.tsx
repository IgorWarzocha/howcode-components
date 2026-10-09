import type { KeyboardEvent } from 'react'
import type { DockPanel } from './workspace-dock-panel.js'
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
}: {
  ids: string[]
  panels: DockPanel[]
  selected: string
  move: (id: string, placement: SurfacePlacement) => void
  main?: boolean
}) {
  const { host, surfaces } = useWorkspaceSurfaceHost()
  return (
    <div
      className={main ? 'workspace-main-tabs' : 'workspace-group-tabs'}
      role="tablist"
      aria-label={main ? 'Main panels' : 'Grouped panels'}
    >
      {ids.map((id) => {
        const group = host.groups.find(id)
        const members = group?.id === id ? group.members : [id]
        return (
          <div key={id} className="workspace-tab-cluster" data-workspace-group={group?.id}>
            {members.map((member) => (
              <div key={member} className="workspace-main-tab" role="presentation">
                <button
                  type="button"
                  role="tab"
                  data-workspace-tab={member}
                  onPointerDown={(event) => {
                    if (member !== 'chat') host.startDrag(member, event)
                  }}
                  aria-selected={selected === id && (!group || group.selected === member)}
                  tabIndex={selected === id && (!group || group.selected === member) ? 0 : -1}
                  title={
                    member === 'chat'
                      ? 'Chat is pinned outside groups.'
                      : 'Drag out to detach; hold over another tab to group. Alt + G: group with next panel. Alt + arrows: detach and place.'
                  }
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
                  {member === 'chat'
                    ? 'Chat'
                    : (panels.find((panel) => panel.id === member)?.title ?? member)}
                </button>
                {surfaces.find((surface) => surface.id === member)?.actions}
              </div>
            ))}
            {group && group.id === id ? (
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
    </div>
  )
}
