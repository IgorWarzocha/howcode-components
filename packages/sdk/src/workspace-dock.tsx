import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useState } from 'react'
import {
  type DockPanel,
  WorkspaceDockPanel,
  WorkspaceSidebarResize,
} from './workspace-dock-panel.js'
import { WORKSPACE_DETAIL_ID, WorkspaceSurfaceDropTarget } from './workspace-drop-target.js'
import {
  type SurfacePlacement,
  useWorkspaceSurfaceHost,
  WorkspaceSurfaceAnchor,
} from './workspace-surfaces.js'
import './workspace-dock.css'

export type DockLayout = {
  placement: 'main' | 'left' | 'right' | 'floating'
  sidebarWidth: number
  floatingWidth: number
  floatingHeight: number
  floatingX: number
  floatingY: number
}

function navigateTab(event: KeyboardEvent<HTMLButtonElement>) {
  const controls =
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
  if (!controls) return
  let next = [...controls].indexOf(event.currentTarget)
  switch (event.key) {
    case 'ArrowLeft':
      next = (next - 1 + controls.length) % controls.length
      break
    case 'ArrowRight':
      next = (next + 1) % controls.length
      break
    case 'Home':
      next = 0
      break
    case 'End':
      next = controls.length - 1
      break
    default:
      return
  }
  event.preventDefault()
  controls[next]?.focus()
  controls[next]?.click()
}

/** One geometry owner for installed surfaces and the workspace's built-in detail. */
export function WorkspaceDock({
  children,
  detail,
  layout,
  footerInset,
  detailLabel = 'Workspace detail',
  onLayoutChange,
}: {
  children: ReactNode
  detail: ReactNode
  layout: DockLayout
  footerInset: number
  detailLabel?: string
  onLayoutChange?: ((patch: Partial<DockLayout>) => void) | undefined
}) {
  const { host, surfaces, activeMain } = useWorkspaceSurfaceHost()
  const [widths, setWidths] = useState({ left: layout.sidebarWidth, right: layout.sidebarWidth })
  const [detailWeight, setDetailWeight] = useState(1)
  const hasDetail = Boolean(detail)
  const detailPlacement = layout.placement
  useEffect(() => {
    if (hasDetail && detailPlacement === 'main') host.selectMain(WORKSPACE_DETAIL_ID)
  }, [host, hasDetail, detailPlacement])
  const panels: DockPanel[] = [
    ...(detail
      ? [
          {
            id: WORKSPACE_DETAIL_ID,
            title: detailLabel,
            layout,
            weight: detailWeight,
            content: detail,
          },
        ]
      : []),
    ...surfaces
      .filter((surface) => surface.placement !== 'inline')
      .map((surface) => ({
        id: surface.id,
        title: surface.title,
        weight: surface.weight,
        layout: {
          ...surface,
          placement: surface.placement === 'inline' ? 'main' : surface.placement,
          sidebarWidth: 480,
        },
        content: <WorkspaceSurfaceAnchor id={surface.id} />,
      })),
  ]
  const main = panels.filter((panel) => panel.layout.placement === 'main')
  const selected = main.some((panel) => panel.id === activeMain) ? activeMain : 'chat'
  const left = panels.filter((panel) => panel.layout.placement === 'left')
  const right = panels.filter((panel) => panel.layout.placement === 'right')
  const tabs = main.length > 0
  const style = {
    '--workspace-footer-inset': `${footerInset}px`,
    '--workspace-tab-height': tabs ? '36px' : '0px',
    '--workspace-left-width': left.length > 0 ? `min(${widths.left}px, 45%)` : '0px',
    '--workspace-right-width': right.length > 0 ? `min(${widths.right}px, 45%)` : '0px',
  } as CSSProperties
  const moveDetail = (placement: SurfacePlacement, point: { x: number; y: number }) => {
    const next = placement === 'inline' ? 'floating' : placement
    onLayoutChange?.({ placement: next, floatingX: point.x * 100, floatingY: point.y * 100 })
    if (next === 'main') host.selectMain(WORKSPACE_DETAIL_ID)
  }
  const resizeDockPanel = (panel: DockPanel, patch: Partial<DockLayout>) => {
    if (panel.id === WORKSPACE_DETAIL_ID) onLayoutChange?.(patch)
    else host.resize(panel.id, patch)
  }
  const setWeight = (panel: DockPanel, weight: number) => {
    if (panel.id === WORKSPACE_DETAIL_ID) setDetailWeight(weight)
    else host.resize(panel.id, { weight })
  }
  return (
    <WorkspaceSurfaceDropTarget style={style} onDetailMove={moveDetail}>
      <div
        className="workspace-content-column"
        data-main-active={selected !== 'chat'}
        data-sidebar={left.length + right.length > 0}
      >
        {children}
      </div>
      {tabs ? (
        <div className="workspace-main-tabs" role="tablist" aria-label="Main panels">
          {[{ id: 'chat', title: 'Chat' }, ...main].map((panel) => (
            <button
              key={panel.id}
              type="button"
              role="tab"
              aria-selected={selected === panel.id}
              tabIndex={selected === panel.id ? 0 : -1}
              onClick={() => host.selectMain(panel.id)}
              onKeyDown={navigateTab}
            >
              {panel.title}
            </button>
          ))}
        </div>
      ) : null}
      {panels.map((panel) => (
        <WorkspaceDockPanel
          key={panel.id}
          panel={panel}
          siblings={panel.layout.placement === 'left' ? left : right}
          narrowSiblings={[...left, ...right]}
          selected={selected}
          footerInset={footerInset}
          resize={resizeDockPanel}
          setWeight={setWeight}
        />
      ))}
      {(['left', 'right'] as const)
        .filter((side) => (side === 'left' ? left : right).length > 0)
        .map((side) => (
          <WorkspaceSidebarResize
            key={side}
            side={side}
            width={widths[side]}
            commit={(width) => {
              setWidths({ ...widths, [side]: width })
              if (
                (side === 'left' ? left : right).some((panel) => panel.id === WORKSPACE_DETAIL_ID)
              )
                onLayoutChange?.({ sidebarWidth: width })
            }}
          />
        ))}
    </WorkspaceSurfaceDropTarget>
  )
}
