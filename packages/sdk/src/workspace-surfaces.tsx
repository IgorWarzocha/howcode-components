import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import { RetainedSurfaceLayer } from './retained-surface-layer.js'
import type { DockLayout } from './workspace-dock.js'
import { createWorkspaceGroups } from './workspace-groups.js'
import {
  applyWorkspaceLayoutOperation,
  createWorkspaceLayoutSnapshot,
  parseWorkspaceLayoutSnapshot,
  type WorkspaceLayoutOperation,
  type WorkspaceLayoutSnapshot,
  type WorkspacePanelLayout,
} from './workspace-layout-state.js'
import { projectSplits, updateSplit, visibleSplitTree } from './workspace-splits.js'

export type SurfacePlacement = 'inline' | 'main' | 'left' | 'right' | 'floating'
export type WorkspaceSurface = {
  id: string
  title: string
  actions?: ReactNode
  anchor: HTMLElement
  placement: SurfacePlacement
  floatingX: number
  floatingY: number
  floatingWidth: number
  floatingHeight: number
  weight: number
}

export function createWorkspaceSurfaceHost() {
  const surfaces = new Map<string, WorkspaceSurface>()
  const defaultPlacements = new Map<string, SurfacePlacement>()
  const anchors = new Map<string, HTMLElement>()
  const visiblePanels = new Set<string>()
  const listeners = new Set<() => void>()
  const layoutListeners = new Set<(snapshot: WorkspaceLayoutSnapshot) => void>()
  const savedPanels = new Map<string, WorkspaceLayoutSnapshot['panels'][number]>()
  let sidebarWidths = { left: 480, right: 480 }
  let lastLayout = ''
  let layoutQueued = false
  let snapshot: WorkspaceSurface[] = []
  let activeMain = 'chat'
  let mainOrder: string[] = []
  const sideOrder: Record<'left' | 'right', string[]> = { left: [], right: [] }
  let frontOrder: string[] = []
  let portalPlane: HTMLDivElement | null = null
  let draggingId: string | null = null
  let gestureId: string | null = null
  let dragStart: ((id: string, event: React.PointerEvent<HTMLElement>) => void) | null = null
  let cancelDrag: (() => void) | null = null
  let groupNext: ((id: string) => void) | null = null
  let preview: { id: string; anchor: HTMLElement } | null = null
  let splitPreview: { group: string; split: string; ratio: number } | null = null
  const publish = () => {
    snapshot = [...surfaces.values()]
    for (const listener of listeners) listener()
    if (layoutQueued) return
    layoutQueued = true
    queueMicrotask(() => {
      layoutQueued = false
      const layout = exportLayout()
      const encoded = JSON.stringify(layout)
      if (encoded === lastLayout) return
      lastLayout = encoded
      for (const listener of layoutListeners) listener(layout)
    })
  }
  const groups = createWorkspaceGroups(publish)
  const exportLayout = (): WorkspaceLayoutSnapshot => {
    for (const surface of surfaces.values())
      savedPanels.set(surface.id, {
        id: surface.id,
        title: surface.title,
        weight: surface.weight,
        layout: {
          placement: surface.placement,
          sidebarWidth: 480,
          floatingWidth: surface.floatingWidth,
          floatingHeight: surface.floatingHeight,
          floatingX: surface.floatingX,
          floatingY: surface.floatingY,
        },
      })
    const outer = new Set([...savedPanels.keys()].filter((id) => !groups.find(id)))
    for (const group of groups.all()) outer.add(group.id)
    return parseWorkspaceLayoutSnapshot({
      version: 1,
      panels: [...savedPanels.values()],
      groups: groups.all(),
      activeMain: activeMain === 'chat' || outer.has(activeMain) ? activeMain : 'chat',
      orders: {
        main: mainOrder.filter((id) => outer.has(id)),
        left: sideOrder.left.filter((id) => outer.has(id)),
        right: sideOrder.right.filter((id) => outer.has(id)),
        floating: frontOrder.filter((id) => outer.has(id)),
      },
      sidebarWidths,
    })
  }
  const applyLayout = (value: unknown, commit: boolean) => {
    const next = parseWorkspaceLayoutSnapshot(value)
    cancelDrag?.()
    savedPanels.clear()
    for (const panel of next.panels) savedPanels.set(panel.id, panel)
    for (const [id, surface] of surfaces) {
      const panel = savedPanels.get(id)
      surfaces.set(id, {
        ...surface,
        ...(panel
          ? { ...panel.layout, weight: panel.weight }
          : {
              placement: defaultPlacements.get(id) ?? 'inline',
              floatingX: 50,
              floatingY: 30,
              floatingWidth: 700,
              floatingHeight: 500,
              weight: 1,
            }),
      })
    }
    activeMain = next.activeMain
    mainOrder = next.orders.main
    sideOrder.left = next.orders.left
    sideOrder.right = next.orders.right
    frontOrder = next.orders.floating
    sidebarWidths = next.sidebarWidths
    groups.restore(next.groups)
    // Hydration is not a user commit; no subscription echo or intermediate snapshots.
    if (!commit) lastLayout = JSON.stringify(exportLayout())
    publish()
  }
  const restoreLayout = (value: unknown) => applyLayout(value, false)
  const dispatchLayout = (operation: WorkspaceLayoutOperation) =>
    applyLayout(applyWorkspaceLayoutOperation(exportLayout(), operation), true)
  const forgetPanel = (id: string) => {
    const group = groups.find(id)
    if (gestureId === id || gestureId === group?.id) cancelDrag?.()
    groups.remove(id)
    const removed = new Set([id, ...(group && !groups.find(group.id) ? [group.id] : [])])
    frontOrder = frontOrder.filter((item) => !removed.has(item))
    mainOrder = mainOrder.filter((item) => !removed.has(item))
    sideOrder.left = sideOrder.left.filter((item) => !removed.has(item))
    sideOrder.right = sideOrder.right.filter((item) => !removed.has(item))
    if (removed.has(activeMain)) activeMain = 'chat'
    publish()
  }
  const splitProjection = (
    id: string,
    visible: ReadonlySet<string> = new Set([...surfaces.keys(), ...visiblePanels]),
  ) => {
    const group = groups.find(id)
    if (!group) return undefined
    const tree =
      splitPreview?.group === group.id
        ? updateSplit(group.tree, splitPreview.split, { ratio: splitPreview.ratio })
        : group.tree
    const projected = visibleSplitTree(tree, visible)
    return projected ? projectSplits(projected) : undefined
  }
  return {
    groups,
    exportLayout,
    restoreLayout,
    resetLayout() {
      restoreLayout(createWorkspaceLayoutSnapshot())
    },
    subscribeLayout(listener: (snapshot: WorkspaceLayoutSnapshot) => void) {
      layoutListeners.add(listener)
      return () => {
        layoutListeners.delete(listener)
      }
    },
    dispatchLayout,
    sidebarWidths: () => sidebarWidths,
    setSidebarWidth(side: 'left' | 'right', width: number) {
      sidebarWidths = { ...sidebarWidths, [side]: width }
      publish()
    },
    panelLayout: (id: string) => savedPanels.get(id),
    registerPanelLayout(id: string, title: string, layout: WorkspacePanelLayout, weight = 1) {
      const panel = savedPanels.get(id)
      if (panel?.title === title) return
      savedPanels.set(id, panel ? { ...panel, title } : { id, title, layout, weight })
      publish()
    },
    updatePanelLayout(id: string, patch: Partial<WorkspacePanelLayout> & { weight?: number }) {
      const panel = savedPanels.get(id)
      if (!panel) return
      const { weight, ...layout } = patch
      savedPanels.set(id, {
        ...panel,
        layout: { ...panel.layout, ...layout },
        weight: weight ?? panel.weight,
      })
      publish()
    },
    previewSplit(group: string, split: string, ratio: number) {
      splitPreview = { group, split, ratio }
    },
    endSplitPreview() {
      splitPreview = null
    },
    splitProjection,
    memberBounds: (id: string, visible?: ReadonlySet<string>) =>
      splitProjection(id, visible)?.members.get(id),
    setPanelVisible(id: string, visible: boolean) {
      if (visiblePanels.has(id) === visible) return
      if (visible) visiblePanels.add(id)
      else visiblePanels.delete(id)
      publish()
    },
    forgetPanel,
    group(id: string, target: string, layout: DockLayout, whole: boolean) {
      const targetId = groups.find(target)?.id ?? target
      const sourceId = groups.find(id)?.id
      const group = groups.join(id, target, layout, whole)
      if (!group) return
      const members = new Set(group.members)
      if (whole && sourceId && sourceId !== group.id) members.add(sourceId)
      mainOrder = mainOrder
        .map((item) => (item === targetId ? group.id : item))
        .filter((item) => !members.has(item))
      for (const side of ['left', 'right'] as const)
        sideOrder[side] = sideOrder[side]
          .map((item) => (item === targetId ? group.id : item))
          .filter((item) => !members.has(item))
      if (layout.placement === 'main') activeMain = group.id
      if (layout.placement === 'floating')
        frontOrder = [
          ...frontOrder.filter((item) => item !== group.id && !members.has(item)),
          group.id,
        ]
      publish()
    },
    setGroupNext(join: typeof groupNext) {
      groupNext = join
    },
    groupNext(id: string) {
      groupNext?.(id)
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    snapshot: () => snapshot,
    portalPlane: () => portalPlane,
    setPortalPlane(element: HTMLDivElement | null) {
      if (portalPlane === element) return
      portalPlane = element
      publish()
    },
    forgetFloat(id: string) {
      if (!frontOrder.includes(id)) return
      frontOrder = frontOrder.filter((item) => item !== id)
      publish()
    },
    activeMain: () => activeMain,
    order: (placement: SurfacePlacement) =>
      placement === 'main'
        ? mainOrder
        : placement === 'left' || placement === 'right'
          ? sideOrder[placement]
          : [],
    reorderPanels(
      placement: 'main' | 'left' | 'right',
      id: string,
      target: string,
      after: boolean,
      ids: string[],
    ) {
      const ordered = ids.filter((item) => item !== id)
      const index = target === 'chat' ? 0 : ordered.indexOf(target) + Number(after)
      ordered.splice(Math.max(0, index), 0, id)
      if (placement === 'main') mainOrder = ordered
      else sideOrder[placement] = ordered
      publish()
    },
    layer(id: string, placement: SurfacePlacement, offset = 0) {
      const panelId = groups.find(id)?.id ?? id
      if (draggingId === panelId || draggingId === id)
        return 31 + 3 * (frontOrder.length + 1) + offset
      if (placement !== 'floating') return (placement === 'inline' ? 10 : 20) + offset
      const index = frontOrder.indexOf(panelId)
      return 31 + 3 * (index + 1) + offset
    },
    bringToFront(id: string) {
      const panelId = groups.find(id)?.id ?? id
      if (frontOrder.at(-1) === panelId) return
      frontOrder = [...frontOrder.filter((item) => item !== panelId), panelId]
      publish()
    },
    selectMain(id: string) {
      groups.select(id)
      const group = groups.find(id)
      if (!group || group.layout.placement === 'main') {
        activeMain = group?.id ?? id
        if (id !== 'chat' && !mainOrder.includes(activeMain)) mainOrder.push(activeMain)
      }
      if (group?.layout.placement === 'floating') {
        frontOrder = [...frontOrder.filter((item) => item !== group.id), group.id]
      }
      publish()
    },
    draggingId: () => draggingId,
    setDragStart(start: typeof dragStart, cancel: (() => void) | null = null) {
      cancelDrag = cancel
      dragStart = start
    },
    startDrag(id: string, event: React.PointerEvent<HTMLElement>) {
      if (event.button !== 0 || !event.isPrimary) return
      cancelDrag?.()
      gestureId = id
      dragStart?.(id, event)
    },
    previewAnchor: (id: string) =>
      preview?.id === id || (preview && groups.find(id)?.id === preview.id)
        ? (preview?.anchor ?? null)
        : null,
    beginDrag(id: string, anchor: HTMLElement | null) {
      draggingId = id
      preview = anchor ? { id, anchor } : null
      publish()
    },
    endDrag() {
      gestureId = null
      draggingId = null
      preview = null
      publish()
    },
    dockAnchor: (id: string) => anchors.get(id) ?? null,
    setDockAnchor(id: string, anchor: HTMLElement | null) {
      if (anchor) anchors.set(id, anchor)
      else anchors.delete(id)
      publish()
    },
    register(surface: WorkspaceSurface) {
      defaultPlacements.set(surface.id, surface.placement)
      const saved = savedPanels.get(surface.id)
      surfaces.set(surface.id, {
        ...surface,
        ...(saved ? { ...saved.layout, weight: saved.weight } : {}),
      })
      publish()
      return () => {
        if (surfaces.get(surface.id)?.anchor !== surface.anchor) return
        exportLayout()
        surfaces.delete(surface.id)
        defaultPlacements.delete(surface.id)
        if (gestureId === surface.id || gestureId === groups.find(surface.id)?.id) cancelDrag?.()
        publish()
      }
    },
    updateMetadata(id: string, title: string, actions: ReactNode) {
      const surface = surfaces.get(id)
      if (!surface || (surface.title === title && surface.actions === actions)) return
      surfaces.set(id, { ...surface, title, actions })
      publish()
    },
    resize(
      id: string,
      patch: Partial<
        Pick<
          WorkspaceSurface,
          'floatingWidth' | 'floatingHeight' | 'floatingX' | 'floatingY' | 'weight'
        >
      >,
    ) {
      const surface = surfaces.get(id)
      if (!surface) return
      surfaces.set(id, { ...surface, ...patch })
      publish()
    },
    move(id: string, placement: SurfacePlacement, point?: { x: number; y: number }) {
      dispatchLayout({ type: 'move', id, placement, ...(point ? { point } : {}) })
    },
  }
}
const SurfaceContext = createContext<ReturnType<typeof createWorkspaceSurfaceHost> | null>(null)
export const PanelPlacementContext = createContext<SurfacePlacement>('inline')

export function WorkspaceSurfacesProvider({ children }: { children: ReactNode }) {
  const surfaces = useMemo(createWorkspaceSurfaceHost, [])
  return (
    <SurfaceContext value={surfaces}>
      {children}
      {createPortal(
        <div
          ref={surfaces.setPortalPlane}
          data-workspace-surface-plane
          style={{ position: 'fixed', inset: 0, zIndex: 25, pointerEvents: 'none' }}
        />,
        document.body,
      )}
    </SurfaceContext>
  )
}
export function useWorkspaceSurfaceHost() {
  const host = useContext(SurfaceContext)
  if (!host) throw new Error('Workspace surface host is unavailable.')
  const surfaces = useSyncExternalStore(host.subscribe, host.snapshot, host.snapshot)
  return {
    host,
    surfaces,
    activeMain: host.activeMain(),
    draggingId: host.draggingId(),
    portalPlane: host.portalPlane(),
  }
}

export function RetainedWorkspaceSurface({
  id,
  title,
  actions,
  content,
  initialPlacement = 'inline',
}: {
  id: string
  title: string
  actions?: ReactNode
  content: ReactNode
  initialPlacement?: SurfacePlacement
}) {
  const { host, surfaces, portalPlane } = useWorkspaceSurfaceHost()
  const anchor = useRef<HTMLDivElement>(null)
  const registered = surfaces.find((surface) => surface.id === id)
  const inline = (!registered || registered.placement === 'inline') && !host.groups.find(id)
  useEffect(() => {
    if (!anchor.current) return
    return host.register({
      id,
      title: id,
      anchor: anchor.current,
      placement: initialPlacement,
      floatingX: 50,
      floatingY: 30,
      floatingWidth: 700,
      floatingHeight: 500,
      weight: 1,
    })
  }, [host, id, initialPlacement])
  useEffect(() => host.updateMetadata(id, title, actions), [host, id, title, actions])
  return (
    <>
      <div
        ref={anchor}
        style={{ height: inline ? 360 : 0, minWidth: 0 }}
        data-retained-surface={id}
      />
      {registered && portalPlane
        ? createPortal(
            <RetainedSurfaceLayer
              owner={id}
              anchor={
                host.previewAnchor(id) ??
                (registered.placement === 'inline' && !host.groups.find(id)
                  ? registered.anchor
                  : host.dockAnchor(id))
              }
              insetTop={
                host.previewAnchor(id) &&
                host.draggingId() === host.groups.find(id)?.id &&
                host.groups.find(id)?.layout.placement !== 'main'
                  ? 36
                  : 0
              }
              getRegion={() =>
                host.previewAnchor(id) && host.draggingId() === host.groups.find(id)?.id
                  ? host.memberBounds(id)
                  : undefined
              }
              zIndex={host.layer(
                id,
                host.groups.find(id)?.layout.placement ?? registered.placement,
                1,
              )}
              onActivate={() => {
                if ((host.groups.find(id)?.layout.placement ?? registered.placement) === 'floating')
                  host.bringToFront(id)
              }}
            >
              {content}
            </RetainedSurfaceLayer>,
            portalPlane,
          )
        : null}
    </>
  )
}

export function WorkspaceSurfaceAnchor({ id }: { id: string }) {
  const { host } = useWorkspaceSurfaceHost()
  const anchor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    host.setDockAnchor(id, anchor.current)
    return () => host.setDockAnchor(id, null)
  }, [host, id])
  return <div ref={anchor} style={{ flex: 1, minHeight: 0 }} />
}

export function WorkspaceSurfaceHeader({
  id,
  title,
  onMove,
  children,
}: {
  id: string
  title: string
  onMove?: ((placement: SurfacePlacement) => void) | undefined
  children?: ReactNode
}) {
  const { host, surfaces } = useWorkspaceSurfaceHost()
  const detailPlacement = useContext(PanelPlacementContext)
  const currentPlacement =
    surfaces.find((surface) => surface.id === id)?.placement ?? detailPlacement
  const move = (placement: SurfacePlacement) => {
    const group = host.groups.find(id)
    if (group) host.groups.detach(id)
    if (onMove) onMove(placement)
    else host.move(id, placement)
  }
  return (
    <header
      hidden={currentPlacement === 'main' || Boolean(host.groups.find(id))}
      style={{
        display: currentPlacement === 'main' || host.groups.find(id) ? 'none' : 'flex',
        padding: 8,
        background: 'var(--panel)',
        color: 'var(--text)',
        borderBottom: '1px solid var(--border)',
      }}
    >
      <button
        type="button"
        data-workspace-tab={id}
        aria-label={`Move ${title}`}
        title="Drag to place; hold over another header to group. Alt + G: group with next panel. Alt + arrows: place. Escape: undock."
        onPointerDown={(event) => host.startDrag(id, event)}
        style={{ flex: 1, textAlign: 'left', cursor: 'grab', touchAction: 'none' }}
        onKeyDown={(event) => {
          if (event.altKey && event.key.toLowerCase() === 'g') {
            event.preventDefault()
            event.stopPropagation()
            host.groupNext(id)
            return
          }
          const placements: Record<string, SurfacePlacement> = {
            ArrowLeft: 'left',
            ArrowRight: 'right',
            ArrowUp: 'main',
            ArrowDown: 'floating',
          }
          const placement = placements[event.key]
          if (event.altKey && placement) {
            event.preventDefault()
            event.stopPropagation()
            move(placement)
          } else if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            move('inline')
          }
        }}
      >
        {title}
      </button>
      {children}
    </header>
  )
}
