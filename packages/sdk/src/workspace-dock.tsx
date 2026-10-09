import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react'
import {
  type DockPanel,
  WorkspaceDockPanel,
  WorkspaceSidebarResize,
} from './workspace-dock-panel.js'
import { WORKSPACE_DETAIL_ID, WorkspaceSurfaceDropTarget } from './workspace-drop-target.js'
import { visibleWorkspaceGroup, type WorkspaceGroup } from './workspace-groups.js'
import { WorkspacePanelTabs } from './workspace-panel-tabs.js'
import {
  PanelPlacementContext,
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

function memberSelection(
  group: WorkspaceGroup | undefined,
  chrome: boolean,
  id: string,
  main: string,
) {
  if (!group || chrome) return main
  return group.layout.placement !== 'main' || main === group.id ? id : ''
}

/** One geometry owner for installed surfaces and the workspace's built-in detail. */
export function WorkspaceDock({
  children,
  detail,
  layout,
  footerInset,
  detailLabel = 'Workspace detail',
  onLayoutChange,
  toolbar,
}: {
  children: ReactNode
  detail: ReactNode
  layout: DockLayout
  footerInset: number
  detailLabel?: string
  onLayoutChange?: ((patch: Partial<DockLayout>) => void) | undefined
  toolbar?: ReactNode
}) {
  const { host, surfaces, activeMain } = useWorkspaceSurfaceHost()
  const widths = host.sidebarWidths()
  const savedDetail = host.panelLayout(WORKSPACE_DETAIL_ID)
  const detailLayout = savedDetail
    ? {
        ...savedDetail.layout,
        placement:
          savedDetail.layout.placement === 'inline'
            ? ('floating' as const)
            : savedDetail.layout.placement,
      }
    : layout
  const detailWeight = savedDetail?.weight ?? 1
  const hasDetail = Boolean(detail)
  const wasOpen = useRef(hasDetail)
  const detailPlacement = detailLayout.placement
  useEffect(() => {
    if (hasDetail) host.registerPanelLayout(WORKSPACE_DETAIL_ID, detailLabel, layout)
  }, [host, hasDetail, detailLabel, layout])
  useEffect(() => {
    host.setPanelVisible(WORKSPACE_DETAIL_ID, hasDetail)
    return () => host.setPanelVisible(WORKSPACE_DETAIL_ID, false)
  }, [host, hasDetail])
  useEffect(() => {
    const opened = hasDetail && !wasOpen.current
    wasOpen.current = hasDetail
    // Opening is a user transition; initial mounting/hydration preserves saved focus.
    if (!opened) return
    const placement = host.groups.find(WORKSPACE_DETAIL_ID)?.layout.placement ?? detailPlacement
    if (placement === 'main') host.selectMain(WORKSPACE_DETAIL_ID)
    if (placement === 'floating') host.bringToFront(WORKSPACE_DETAIL_ID)
  }, [host, hasDetail, detailPlacement])
  const panels: DockPanel[] = [
    ...(detail
      ? [
          {
            id: WORKSPACE_DETAIL_ID,
            title: detailLabel,
            layout: detailLayout,
            weight: detailWeight,
            content: detail,
          },
        ]
      : []),
    ...surfaces
      .filter((surface) => surface.placement !== 'inline' || host.groups.find(surface.id))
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
  const visibleIds = new Set(panels.map((panel) => panel.id))
  const groups = host.groups.all().flatMap((group) => {
    const projected = visibleWorkspaceGroup(group, visibleIds)
    return projected ? [projected] : []
  })
  const groupPanels: DockPanel[] = groups.map((group) => ({
    id: group.id,
    title: group.members.map((id) => panels.find((panel) => panel.id === id)?.title).join(', '),
    layout: group.layout,
    weight: group.weight,
    content: null,
  }))
  const geometryPanels = [...panels.filter((panel) => !host.groups.find(panel.id)), ...groupPanels]
  const placed = (placement: 'main' | 'left' | 'right') => {
    const order = host.order(placement)
    const rank = new Map(order.map((id, index) => [id, index]))
    return geometryPanels
      .filter((panel) => panel.layout.placement === placement)
      .sort((a, b) => (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length))
  }
  const main = placed('main')
  const selected = main.some((panel) => panel.id === activeMain) ? activeMain : 'chat'
  const left = placed('left')
  const right = placed('right')
  const tabs = main.length > 0 || Boolean(toolbar)
  const style = {
    '--workspace-footer-inset': `${footerInset}px`,
    '--workspace-tab-height': tabs ? '36px' : '0px',
    '--workspace-left-width': left.length > 0 ? `min(${widths.left}px, 45%)` : '0px',
    '--workspace-right-width': right.length > 0 ? `min(${widths.right}px, 45%)` : '0px',
  } as CSSProperties
  const resizeDockPanel = (panel: DockPanel, patch: Partial<DockLayout>) => {
    if (host.groups.find(panel.id)?.id === panel.id) host.groups.resize(panel.id, patch)
    else if (panel.id === WORKSPACE_DETAIL_ID) {
      host.updatePanelLayout(panel.id, patch)
      onLayoutChange?.(patch)
    } else host.resize(panel.id, patch)
  }
  const setWeight = (panel: DockPanel, weight: number) => {
    if (host.groups.find(panel.id)?.id === panel.id) host.groups.resize(panel.id, { weight })
    else if (panel.id === WORKSPACE_DETAIL_ID) host.updatePanelLayout(panel.id, { weight })
    else host.resize(panel.id, { weight })
  }
  const movePanel = (id: string, placement: SurfacePlacement, point?: { x: number; y: number }) => {
    if (id !== WORKSPACE_DETAIL_ID) return host.move(id, placement, point)
    const previous = host.groups.detach(id)
    const next = placement === 'inline' ? 'floating' : placement
    const patch = {
      ...previous,
      placement: next,
      ...(point ? { floatingX: point.x * 100, floatingY: point.y * 100 } : {}),
    }
    host.updatePanelLayout(id, patch)
    onLayoutChange?.(patch)
    if (next === 'main') host.selectMain(id)
    if (next === 'floating') host.bringToFront(id)
  }
  return (
    <WorkspaceSurfaceDropTarget style={style} onPanelMove={movePanel}>
      <div
        className="workspace-content-column"
        data-main-active={selected !== 'chat'}
        data-sidebar={left.length + right.length > 0}
      >
        {children}
      </div>
      {tabs ? (
        <WorkspacePanelTabs
          ids={['chat', ...main.map((panel) => panel.id)]}
          panels={panels}
          groups={groups}
          selected={selected}
          move={movePanel}
          main
          toolbar={toolbar}
        />
      ) : null}
      {[...panels, ...groupPanels].map((original) => {
        const group = groups.find(
          (candidate) => candidate.id === original.id || candidate.members.includes(original.id),
        )
        const chrome = group?.id === original.id
        const panel = group ? { ...original, layout: group.layout, weight: group.weight } : original
        const groupPanel = groupPanels.find((item) => item.id === group?.id)
        return (
          <PanelPlacementContext key={panel.id} value={panel.layout.placement}>
            <WorkspaceDockPanel
              key={panel.id}
              panel={panel}
              siblings={panel.layout.placement === 'left' ? left : right}
              narrowSiblings={[...left, ...right]}
              selected={memberSelection(group, chrome, panel.id, selected)}
              geometryPanel={groupPanel ?? panel}
              grouped={Boolean(group) && !chrome}
              visibleIds={visibleIds}
              visibleGroup={group}
              groupChrome={
                chrome ? (
                  <WorkspacePanelTabs
                    ids={[panel.id]}
                    panels={panels}
                    groups={groups}
                    selected={panel.id}
                    move={movePanel}
                  />
                ) : null
              }
              resize={resizeDockPanel}
              setWeight={setWeight}
              zIndex={host.layer(panel.id, panel.layout.placement)}
              controlsLayer={host.layer(panel.id, panel.layout.placement, 2)}
              onActivate={() => {
                if (panel.layout.placement === 'floating') host.bringToFront(panel.id)
              }}
            />
          </PanelPlacementContext>
        )
      })}
      {(['left', 'right'] as const)
        .filter((side) => (side === 'left' ? left : right).length > 0)
        .map((side) => (
          <WorkspaceSidebarResize
            key={side}
            side={side}
            width={widths[side]}
            commit={(width) => {
              host.setSidebarWidth(side, width)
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
