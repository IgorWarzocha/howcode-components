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
import { inheritFloatingGeometry } from './workspace-layout.js'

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

function createSurfaces() {
  const surfaces = new Map<string, WorkspaceSurface>()
  const anchors = new Map<string, HTMLElement>()
  const listeners = new Set<() => void>()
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
  const publish = () => {
    snapshot = [...surfaces.values()]
    for (const listener of listeners) listener()
  }
  const groups = createWorkspaceGroups(publish)
  const place = (id: string, placement: SurfacePlacement) => {
    if (placement === 'main') {
      activeMain = id
      if (!mainOrder.includes(id)) mainOrder.push(id)
    } else if (activeMain === id) activeMain = 'chat'
    if ((placement === 'left' || placement === 'right') && !sideOrder[placement].includes(id))
      sideOrder[placement].push(id)
    frontOrder = frontOrder.filter((item) => item !== id)
    if (placement === 'floating') frontOrder.push(id)
    publish()
  }
  const moveGroup = (id: string, placement: SurfacePlacement, point?: { x: number; y: number }) => {
    const next = placement === 'inline' ? 'floating' : placement
    groups.resize(id, {
      placement: next,
      ...(point ? { floatingX: point.x * 100, floatingY: point.y * 100 } : {}),
    })
    place(id, next)
  }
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
  return {
    groups,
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
      preview?.id === id ||
      (preview && groups.find(id)?.id === preview.id && groups.find(id)?.selected === id)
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
      surfaces.set(surface.id, surface)
      publish()
      return () => {
        if (surfaces.get(surface.id)?.anchor !== surface.anchor) return
        surfaces.delete(surface.id)
        forgetPanel(surface.id)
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
      const group = groups.find(id)
      if (group?.id === id) {
        moveGroup(id, placement, point)
        return
      }
      const previous = groups.detach(id)
      const surface = surfaces.get(id)
      if (!surface) return
      surfaces.set(id, {
        ...inheritFloatingGeometry(surface, previous),
        placement,
        ...(point
          ? {
              floatingX: Math.max(0, Math.min(100, point.x * 100)),
              floatingY: Math.max(0, Math.min(100, point.y * 100)),
            }
          : {}),
      })
      place(id, placement)
    },
  }
}
const SurfaceContext = createContext<ReturnType<typeof createSurfaces> | null>(null)
export const PanelPlacementContext = createContext<SurfacePlacement>('inline')

export function WorkspaceSurfacesProvider({ children }: { children: ReactNode }) {
  const surfaces = useMemo(createSurfaces, [])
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
}: {
  id: string
  title: string
  actions?: ReactNode
  content: ReactNode
}) {
  const { host, surfaces, portalPlane } = useWorkspaceSurfaceHost()
  const anchor = useRef<HTMLDivElement>(null)
  const registered = surfaces.find((surface) => surface.id === id)
  useEffect(() => {
    if (!anchor.current) return
    return host.register({
      id,
      title: id,
      anchor: anchor.current,
      placement: 'inline',
      floatingX: 50,
      floatingY: 30,
      floatingWidth: 700,
      floatingHeight: 500,
      weight: 1,
    })
  }, [host, id])
  useEffect(() => host.updateMetadata(id, title, actions), [host, id, title, actions])
  return (
    <>
      <div ref={anchor} style={{ height: 360, minWidth: 0 }} data-retained-surface={id} />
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
                host.groups.find(id) &&
                host.groups.find(id)?.layout.placement !== 'main'
                  ? 36
                  : 0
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
