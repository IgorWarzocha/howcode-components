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
  let frontOrder: string[] = []
  let portalPlane: HTMLDivElement | null = null
  let draggingId: string | null = null
  let gestureId: string | null = null
  let dragStart: ((id: string, event: React.PointerEvent<HTMLElement>) => void) | null = null
  let cancelDrag: (() => void) | null = null
  let preview: { id: string; anchor: HTMLElement } | null = null
  const publish = () => {
    snapshot = [...surfaces.values()]
    for (const listener of listeners) listener()
  }
  return {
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
    mainOrder: () => mainOrder,
    reorderMain(id: string, target: string, after: boolean, ids: string[]) {
      const ordered = ids.filter((item) => item !== id)
      const index = target === 'chat' ? 0 : ordered.indexOf(target) + Number(after)
      ordered.splice(Math.max(0, index), 0, id)
      mainOrder = ordered
      publish()
    },
    layer(id: string, placement: SurfacePlacement, offset = 0) {
      if (draggingId === id) return 31 + 3 * (frontOrder.length + 1) + offset
      if (placement !== 'floating') return (placement === 'inline' ? 10 : 20) + offset
      const index = frontOrder.indexOf(id)
      return 31 + 3 * (index + 1) + offset
    },
    bringToFront(id: string) {
      if (frontOrder.at(-1) === id) return
      frontOrder = [...frontOrder.filter((item) => item !== id), id]
      publish()
    },
    selectMain(id: string) {
      activeMain = id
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
    previewAnchor: (id: string) => (preview?.id === id ? preview.anchor : null),
    beginDrag(id: string, anchor: HTMLElement) {
      draggingId = id
      preview = { id, anchor }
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
        frontOrder = frontOrder.filter((id) => id !== surface.id)
        mainOrder = mainOrder.filter((id) => id !== surface.id)
        if (activeMain === surface.id) activeMain = 'chat'
        if (gestureId === surface.id) {
          cancelDrag?.()
          draggingId = null
          preview = null
        }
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
      const surface = surfaces.get(id)
      if (!surface) return
      surfaces.set(id, {
        ...surface,
        placement,
        ...(point
          ? {
              floatingX: Math.max(0, Math.min(100, point.x * 100)),
              floatingY: Math.max(0, Math.min(100, point.y * 100)),
            }
          : {}),
      })
      if (placement === 'main') activeMain = id
      else if (activeMain === id) activeMain = 'chat'
      if (placement === 'floating') frontOrder = [...frontOrder.filter((item) => item !== id), id]
      else frontOrder = frontOrder.filter((item) => item !== id)
      publish()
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
              anchor={
                host.previewAnchor(id) ??
                (registered.placement === 'inline' ? registered.anchor : host.dockAnchor(id))
              }
              zIndex={host.layer(id, registered.placement, 1)}
              onActivate={() => {
                if (registered.placement === 'floating') host.bringToFront(id)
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
    if (onMove) onMove(placement)
    else host.move(id, placement)
  }
  return (
    <header
      hidden={currentPlacement === 'main'}
      style={{
        display: currentPlacement === 'main' ? 'none' : 'flex',
        padding: 8,
        background: 'var(--panel)',
        color: 'var(--text)',
        borderBottom: '1px solid var(--border)',
      }}
    >
      <button
        type="button"
        aria-label={`Move ${title}`}
        title="Drag to place. Alt + arrows: left, right, main, floating. Escape: undock."
        onPointerDown={(event) => host.startDrag(id, event)}
        style={{ flex: 1, textAlign: 'left', cursor: 'grab', touchAction: 'none' }}
        onKeyDown={(event) => {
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
