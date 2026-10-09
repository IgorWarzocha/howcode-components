import { type CSSProperties, type ReactNode, useEffect, useEffectEvent, useRef } from 'react'
import { createPortal } from 'react-dom'
import { captureWorkspaceInput } from './workspace-resize-handle.js'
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

function finishClick(control: HTMLElement, save: boolean) {
  if (save) control.click()
}
function suppressDragClick() {
  const suppress = (click: MouseEvent) => {
    click.preventDefault()
    click.stopPropagation()
  }
  window.addEventListener('click', suppress, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', suppress, true), 0)
}
function previewSize(
  floating: boolean,
  actual: number,
  configured: number | undefined,
  fallback: number,
) {
  return floating ? actual : configured || fallback
}
function relativePosition(start: number, extent: number, size: number) {
  return extent > size ? start / (extent - size) : 0
}
function returnBounds(element: HTMLElement, id: string) {
  return id === WORKSPACE_DETAIL_ID ? null : chatBounds(element)
}
function markTab(element: HTMLElement, x: number, y: number) {
  const tab = tabAt(element, x, y)
  for (const control of element.querySelectorAll<HTMLElement>('[data-workspace-tab]')) {
    control.toggleAttribute(
      'data-drop-before',
      control === tab &&
        (control.dataset.workspaceTab === 'chat' ||
          x < control.getBoundingClientRect().left + control.offsetWidth / 2),
    )
    control.toggleAttribute(
      'data-drop-after',
      control === tab && !control.hasAttribute('data-drop-before'),
    )
  }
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
  const dropTarget = useRef<SurfacePlacement>('floating')
  const reorderDrop = useEffectEvent((element: HTMLElement, id: string, x: number, y: number) => {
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
  })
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
    element.setAttribute('data-target', dropTarget.current)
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
  const detailMove = useEffectEvent(onDetailMove)
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    let cancel: (() => void) | null = null
    host.setDragStart(
      (id, event) => {
        if (event.button !== 0 || !event.isPrimary) return
        cancel?.()
        event.preventDefault()
        const control = event.currentTarget
        control.focus({ preventScroll: true })
        const pointerId = event.pointerId
        const startX = event.clientX,
          startY = event.clientY
        const source =
          element.querySelector<HTMLElement>(`[data-panel-id="${CSS.escape(id)}"]`) ??
          host.snapshot().find((item) => item.id === id)?.anchor
        if (!source) return
        const initial = source.getBoundingClientRect()
        const surface = host.snapshot().find((item) => item.id === id)
        const bounds = element.getBoundingClientRect()
        const floating = source.dataset.placement === 'floating'
        const width = Math.min(
          bounds.width,
          previewSize(
            floating,
            initial.width,
            surface?.floatingWidth ?? Number(source.dataset.floatingWidth),
            700,
          ),
        )
        const height = Math.min(
          bounds.height,
          previewSize(
            floating,
            initial.height,
            surface?.floatingHeight ?? Number(source.dataset.floatingHeight),
            500,
          ),
        )
        const grabBounds = control.hasAttribute('data-workspace-tab')
          ? control.getBoundingClientRect()
          : initial
        const grabX = Math.max(0, Math.min(width, startX - grabBounds.left))
        const grabY = Math.max(0, Math.min(height, startY - grabBounds.top))
        const preview = document.createElement('div')
        Object.assign(preview.style, {
          position: 'fixed',
          pointerEvents: 'none',
          width: `${width}px`,
          height: `${height}px`,
        })
        let started = false,
          left = 0,
          top = 0,
          x = startX,
          y = startY
        let cleanupShield: (() => void) | null = null
        const commitDrop = () => {
          if (reorderDrop(element, id, x, y)) return
          const placement = dropPlacement(bounds, returnBounds(element, id), x, y)
          const point = {
            x: relativePosition(left, bounds.width, width),
            y: relativePosition(top, bounds.height, height),
          }
          if (id === WORKSPACE_DETAIL_ID) detailMove(placement, point)
          else host.move(id, placement, point)
        }
        let finished = false
        const finish = (save: boolean) => {
          if (finished) return
          finished = true
          cleanupShield?.()
          cancel = null
          host.endDrag()
          if (!started) return finishClick(control, save)
          preview.remove()
          if (!save) return
          suppressDragClick()
          commitDrop()
        }
        const abort = () => finish(false)
        const activatePreview = () => {
          if (started) return
          started = true
          document.body.append(preview)
          host.beginDrag(id, preview)
        }
        const move = (pointer: PointerEvent) => {
          if (pointer.pointerId !== pointerId || finished) return
          if (!pointer.buttons) {
            finish(false)
            return
          }
          x = pointer.clientX
          y = pointer.clientY
          if (!started && Math.hypot(x - startX, y - startY) < 5) return
          activatePreview()
          left = Math.max(0, Math.min(bounds.width - width, x - bounds.left - grabX))
          top = Math.max(0, Math.min(bounds.height - height, y - bounds.top - grabY))
          preview.style.left = `${bounds.left + left}px`
          preview.style.top = `${bounds.top + top}px`
          dropTarget.current = dropPlacement(bounds, returnBounds(element, id), x, y)
          overlay.current?.setAttribute('data-target', dropTarget.current)
          markTab(element, x, y)
        }
        cleanupShield = captureWorkspaceInput(control, pointerId, move, finish)
        cancel = abort
      },
      () => cancel?.(),
    )
    return () => {
      cancel?.()
      host.setDragStart(null)
    }
  }, [host])
  return (
    <div
      ref={viewport}
      className="workspace-dock relative h-full min-h-0 min-w-0 overflow-clip"
      style={style}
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
