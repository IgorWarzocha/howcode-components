import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { type SurfacePlacement, useWorkspaceSurfaceHost } from './workspace-surfaces.js'

export const WORKSPACE_DETAIL_ID = 'workspace-detail'

function dropPlacement(bounds: DOMRect, x: number, y: number): SurfacePlacement {
  if (y < bounds.top + 48) return 'main'
  if (x < bounds.left + Math.min(72, bounds.width * 0.15)) return 'left'
  if (x > bounds.right - Math.min(72, bounds.width * 0.15)) return 'right'
  if (y > bounds.bottom - 48) return 'floating'
  return 'inline'
}

export function WorkspaceSurfaceDropTarget({
  children,
  style,
  onDetailMove,
}: {
  children: ReactNode
  style: CSSProperties
  onDetailMove: (placement: SurfacePlacement, point: { x: number; y: number }) => void
}) {
  const { host, draggingId } = useWorkspaceSurfaceHost()
  const viewport = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = overlay.current
    const anchor = viewport.current
    if (!(element && anchor && draggingId)) return
    const bounds = anchor.getBoundingClientRect()
    Object.assign(element.style, {
      left: `${bounds.left}px`,
      top: `${bounds.top}px`,
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
    })
  }, [draggingId])
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Native drops have equivalent title-handle keyboard shortcuts.
    <div
      ref={viewport}
      className="workspace-dock relative h-full min-h-0 min-w-0 overflow-clip"
      style={style}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('application/x-howcode-surface')) return
        event.preventDefault()
        const placement = dropPlacement(
          event.currentTarget.getBoundingClientRect(),
          event.clientX,
          event.clientY,
        )
        overlay.current?.setAttribute('data-target', placement)
      }}
      onDrop={(event) => {
        const id = event.dataTransfer.getData('application/x-howcode-surface')
        if (!id) return
        event.preventDefault()
        const bounds = event.currentTarget.getBoundingClientRect()
        host.endDrag()
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          return
        const placement = dropPlacement(bounds, event.clientX, event.clientY)
        const point = {
          x: (event.clientX - bounds.left) / bounds.width,
          y: (event.clientY - bounds.top) / bounds.height,
        }
        if (id === WORKSPACE_DETAIL_ID) onDetailMove(placement, point)
        else host.move(id, placement, point)
      }}
    >
      {children}
      {draggingId
        ? createPortal(
            <div
              ref={overlay}
              className="workspace-drop-overlay"
              aria-hidden="true"
              data-target="inline"
            >
              <div className="workspace-drop-main">Main tabs</div>
              <div className="workspace-drop-left">Left</div>
              <div className="workspace-drop-right">Right</div>
              <div className="workspace-drop-inline">
                {draggingId === WORKSPACE_DETAIL_ID ? 'Float' : 'Return to chat'}
              </div>
              <div className="workspace-drop-floating">Float</div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
