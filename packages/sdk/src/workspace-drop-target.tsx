import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { type SurfacePlacement, useWorkspaceSurfaceHost } from './workspace-surfaces.js'

export const WORKSPACE_DETAIL_ID = 'workspace-detail'

function chatBounds(viewport: HTMLElement): DOMRect | null {
  const content = viewport.querySelector<HTMLElement>('[data-workspace-chat-content]')
  const shell = content?.parentElement
  if (!(content && shell) || content.getClientRects().length === 0) return null
  const bounds = content.getBoundingClientRect()
  const padding = getComputedStyle(content)
  const visible = shell.getBoundingClientRect()
  return new DOMRect(
    bounds.left + Number.parseFloat(padding.paddingLeft),
    visible.top,
    bounds.width - Number.parseFloat(padding.paddingLeft) - Number.parseFloat(padding.paddingRight),
    visible.height,
  )
}

function dropPlacement(
  bounds: DOMRect,
  chat: DOMRect | null,
  x: number,
  y: number,
): SurfacePlacement {
  if (y < bounds.top + 48) return 'main'
  if (x < bounds.left + Math.min(72, bounds.width * 0.15)) return 'left'
  if (x > bounds.right - Math.min(72, bounds.width * 0.15)) return 'right'
  if (chat && x >= chat.left && x <= chat.right && y >= chat.top && y <= chat.bottom)
    return 'inline'
  return 'floating'
}

function tabAt(viewport: HTMLElement, x: number, y: number) {
  return [...viewport.querySelectorAll<HTMLElement>('[data-workspace-tab]')].find((tab) => {
    const bounds = tab.getBoundingClientRect()
    return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom
  })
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
  const reorderDrop = (element: HTMLElement, id: string, x: number, y: number) => {
    const tab = tabAt(element, x, y)
    const tabs = [...element.querySelectorAll<HTMLElement>('[data-workspace-tab]')]
    for (const control of tabs) {
      control.removeAttribute('data-drop-before')
      control.removeAttribute('data-drop-after')
    }
    if (!(tab && tabs.some((control) => control.dataset.workspaceTab === id))) return false
    const target = tab.dataset.workspaceTab
    if (target && target !== id)
      host.reorderMain(
        id,
        target,
        x > tab.getBoundingClientRect().left + tab.offsetWidth / 2,
        tabs.flatMap((control) =>
          control.dataset.workspaceTab && control.dataset.workspaceTab !== 'chat'
            ? [control.dataset.workspaceTab]
            : [],
        ),
      )
    return true
  }
  useEffect(() => {
    const element = overlay.current
    const anchor = viewport.current
    if (anchor && !draggingId) {
      for (const tab of anchor.querySelectorAll('[data-workspace-tab]')) {
        tab.removeAttribute('data-drop-before')
        tab.removeAttribute('data-drop-after')
      }
    }
    if (!(element && anchor && draggingId)) return
    const bounds = anchor.getBoundingClientRect()
    Object.assign(element.style, {
      left: `${bounds.left}px`,
      top: `${bounds.top}px`,
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
    })
    const chat = chatBounds(anchor)
    const hint = element.querySelector<HTMLElement>('.workspace-drop-inline')
    if (hint)
      Object.assign(
        hint.style,
        chat && draggingId !== WORKSPACE_DETAIL_ID
          ? {
              display: 'block',
              left: `${chat.left - bounds.left}px`,
              top: `${Math.max(48, chat.top - bounds.top)}px`,
              width: `${chat.width}px`,
              height: `${Math.max(0, Math.min(chat.bottom, bounds.bottom) - Math.max(chat.top, bounds.top + 48))}px`,
            }
          : { display: 'none' },
      )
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
          draggingId === WORKSPACE_DETAIL_ID ? null : chatBounds(event.currentTarget),
          event.clientX,
          event.clientY,
        )
        overlay.current?.setAttribute('data-target', placement)
        const tab = tabAt(event.currentTarget, event.clientX, event.clientY)
        for (const element of event.currentTarget.querySelectorAll<HTMLElement>(
          '[data-workspace-tab]',
        )) {
          element.toggleAttribute(
            'data-drop-before',
            element === tab &&
              (element.dataset.workspaceTab === 'chat' ||
                event.clientX < element.getBoundingClientRect().left + element.offsetWidth / 2),
          )
          element.toggleAttribute(
            'data-drop-after',
            element === tab && !element.hasAttribute('data-drop-before'),
          )
        }
      }}
      onDrop={(event) => {
        const id = event.dataTransfer.getData('application/x-howcode-surface')
        if (!id) return
        event.preventDefault()
        const bounds = event.currentTarget.getBoundingClientRect()
        host.endDrag()
        if (reorderDrop(event.currentTarget, id, event.clientX, event.clientY)) return
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          return
        const placement = dropPlacement(
          bounds,
          id === WORKSPACE_DETAIL_ID ? null : chatBounds(event.currentTarget),
          event.clientX,
          event.clientY,
        )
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
              data-target="floating"
            >
              <div className="workspace-drop-main" />
              <div className="workspace-drop-left" />
              <div className="workspace-drop-right" />
              <div className="workspace-drop-inline" />
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
