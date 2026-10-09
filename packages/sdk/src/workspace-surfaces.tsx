import {
  type CSSProperties,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import { RetainedSurfaceLayer } from './retained-surface-layer.js'

export type SurfacePlacement = 'inline' | 'main' | 'left' | 'right' | 'floating'
type Surface = {
  id: string
  title: string
  anchor: HTMLElement
  placement: SurfacePlacement
  floatingX: number
  floatingY: number
}
function createSurfaces() {
  const surfaces = new Map<string, Surface>()
  const listeners = new Set<() => void>()
  let snapshot: Surface[] = []
  let dockAnchor: HTMLElement | null = null
  let draggingId: string | null = null
  let dragActivation: ReturnType<typeof setTimeout> | null = null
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
    draggingId: () => draggingId,
    beginDrag(id: string) {
      if (dragActivation !== null) clearTimeout(dragActivation)
      draggingId = id
      // Let the browser capture the native drag source before an overlay covers it.
      dragActivation = setTimeout(() => {
        dragActivation = null
        if (!surfaces.has(id)) return
        publish()
      }, 0)
    },
    endDrag() {
      if (dragActivation !== null) clearTimeout(dragActivation)
      dragActivation = null
      draggingId = null
      publish()
    },
    dockAnchor: () => dockAnchor,
    setDockAnchor(anchor: HTMLElement | null) {
      dockAnchor = anchor
      publish()
    },
    register(surface: Surface) {
      surfaces.set(surface.id, surface)
      publish()
      return () => {
        if (surfaces.get(surface.id)?.anchor === surface.anchor) {
          surfaces.delete(surface.id)
          if (draggingId === surface.id) {
            if (dragActivation !== null) clearTimeout(dragActivation)
            dragActivation = null
            draggingId = null
          }
          publish()
        }
      }
    },
    move(id: string, placement: SurfacePlacement, point?: { x: number; y: number }) {
      const surface = surfaces.get(id)
      if (!surface) return
      for (const [key, other] of surfaces)
        surfaces.set(key, {
          ...other,
          placement: key === id ? placement : 'inline',
          ...(key === id && point
            ? {
                floatingX: Math.max(0, Math.min(100, point.x * 100)),
                floatingY: Math.max(0, Math.min(100, point.y * 100)),
              }
            : {}),
        })
      publish()
    },
  }
}
type Surfaces = ReturnType<typeof createSurfaces>
const SurfaceContext = createContext<Surfaces | null>(null)

export function WorkspaceSurfacesProvider({ children }: { children: ReactNode }) {
  const surfaces = useMemo(createSurfaces, [])
  return <SurfaceContext value={surfaces}>{children}</SurfaceContext>
}
function useSurfaces() {
  const surfaces = useContext(SurfaceContext)
  if (!surfaces) throw new Error('Workspace surface host is unavailable.')
  return surfaces
}
export function useWorkspaceSurface() {
  const surfaces = useSurfaces()
  const snapshot = useSyncExternalStore(surfaces.subscribe, surfaces.snapshot, surfaces.snapshot)
  return snapshot.find((surface) => surface.placement !== 'inline') ?? null
}

export function RetainedWorkspaceSurface({
  id,
  title,
  content,
}: {
  id: string
  title: string
  content: ReactNode
}) {
  const surfaces = useSurfaces()
  const anchor = useRef<HTMLDivElement>(null)
  const snapshot = useSyncExternalStore(surfaces.subscribe, surfaces.snapshot, surfaces.snapshot)
  const registered = snapshot.find((surface) => surface.id === id)
  useEffect(() => {
    if (!anchor.current) return
    return surfaces.register({
      id,
      title,
      anchor: anchor.current,
      placement: 'inline',
      floatingX: 50,
      floatingY: 30,
    })
  }, [surfaces, id, title])
  return (
    <>
      <div ref={anchor} style={{ height: 360, minWidth: 0 }} data-retained-surface={id} />
      {registered
        ? createPortal(
            <RetainedSurfaceLayer
              anchor={registered.placement === 'inline' ? registered.anchor : surfaces.dockAnchor()}
            >
              {content}
            </RetainedSurfaceLayer>,
            document.body,
          )
        : null}
    </>
  )
}

export function WorkspaceSurfaceAnchor({ children }: { children?: ReactNode }) {
  const surfaces = useSurfaces()
  const anchor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    surfaces.setDockAnchor(anchor.current)
    return () => surfaces.setDockAnchor(null)
  }, [surfaces])
  return (
    <div ref={anchor} style={{ flex: 1, minHeight: 0 }}>
      {children}
    </div>
  )
}

export function SurfacePlacementControls({ id, title }: { id: string; title: string }) {
  const surfaces = useSurfaces()
  const snapshot = useSyncExternalStore(surfaces.subscribe, surfaces.snapshot, surfaces.snapshot)
  const placement = snapshot.find((surface) => surface.id === id)?.placement ?? 'inline'
  return (
    <header
      style={{
        display: 'flex',
        gap: 8,
        alignItems: 'center',
        padding: 8,
        background: 'var(--panel)',
        color: 'var(--text)',
        borderBottom: '1px solid var(--border)',
      }}
    >
      <button
        type="button"
        draggable
        aria-label={`Move ${title}`}
        title="Drag into the workspace, or choose a placement"
        onDragStart={(event) => {
          event.dataTransfer.setData('application/x-howcode-surface', id)
          event.dataTransfer.effectAllowed = 'move'
          surfaces.beginDrag(id)
        }}
        onDragEnd={() => surfaces.endDrag()}
        onClick={(event) => {
          if (event.detail === 0) surfaces.move(id, placement === 'inline' ? 'floating' : 'inline')
        }}
        style={{ flex: 1, textAlign: 'left', cursor: 'grab' }}
      >
        {title}
      </button>
      <select
        aria-label="View placement"
        value={placement}
        onChange={(event) => surfaces.move(id, event.target.value as SurfacePlacement)}
      >
        {(['inline', 'main', 'left', 'right', 'floating'] as const).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </header>
  )
}
export function WorkspaceSurfaceDropTarget({
  children,
  className,
  style,
  placement,
}: {
  children: ReactNode
  className: string
  style: CSSProperties
  placement: string
}) {
  const surfaces = useSurfaces()
  const viewport = useRef<HTMLDivElement>(null)
  const snapshot = useSyncExternalStore(surfaces.subscribe, surfaces.snapshot, surfaces.snapshot)
  const dragging = snapshot.find((surface) => surface.id === surfaces.draggingId())
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Workspace drops complement the keyboard-accessible placement selector.
    <div
      ref={viewport}
      className={className}
      style={style}
      data-placement={placement}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('application/x-howcode-surface'))
          event.preventDefault()
      }}
      onDrop={(event) => {
        const id = event.dataTransfer.getData('application/x-howcode-surface')
        if (!id) return
        event.preventDefault()
        const bounds = event.currentTarget.getBoundingClientRect()
        surfaces.endDrag()
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          return
        const x = (event.clientX - bounds.left) / bounds.width
        const y = (event.clientY - bounds.top) / bounds.height
        surfaces.move(id, x < 0.22 ? 'left' : x > 0.78 ? 'right' : y < 0.3 ? 'main' : 'floating', {
          x,
          y,
        })
      }}
    >
      {children}
      {dragging ? createPortal(<WorkspaceDropOverlay viewport={viewport} />, document.body) : null}
    </div>
  )
}

function WorkspaceDropOverlay({ viewport }: { viewport: RefObject<HTMLDivElement | null> }) {
  const overlay = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = overlay.current
    const anchor = viewport.current
    if (!(element && anchor)) return
    const bounds = anchor.getBoundingClientRect()
    Object.assign(element.style, {
      left: `${bounds.left}px`,
      top: `${bounds.top}px`,
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
    })
  }, [viewport])
  // The portal stays in the drop target's React event ancestry and intercepts iframe drop hits.
  return (
    <div
      ref={overlay}
      aria-hidden="true"
      style={{
        position: 'fixed',
        zIndex: 50,
        cursor: 'move',
        border: '2px solid var(--accent)',
        background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
      }}
    />
  )
}
