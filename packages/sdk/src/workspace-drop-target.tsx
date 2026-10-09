import { type CSSProperties, type ReactNode, useEffect, useEffectEvent, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { DockLayout } from './workspace-dock.js'
import { createGroupHover } from './workspace-group-hover.js'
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

function tabControls(viewport: HTMLElement, plane: HTMLElement | null) {
  return [
    ...viewport.querySelectorAll<HTMLElement>('[data-workspace-tab]'),
    ...(plane?.querySelectorAll<HTMLElement>('[data-workspace-tab]') ?? []),
  ]
}
function tabAt(
  viewport: HTMLElement,
  plane: HTMLElement | null,
  x: number,
  y: number,
  ignoredOwners: ReadonlySet<string>,
) {
  // The shield owns input, not target geometry. Ignore the moving source, but respect
  // real visual occlusion so a covered tab cannot arm grouping through another panel.
  const hit = document.elementsFromPoint(x, y).find((element) => {
    if (!(plane?.contains(element) || viewport.contains(element))) return false
    const owner = element.closest<HTMLElement>('[data-workspace-owner]')?.dataset.workspaceOwner
    return !(owner && ignoredOwners.has(owner))
  })
  return hit?.closest<HTMLElement>('[data-workspace-tab]') ?? undefined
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

function createDragPreview(
  control: HTMLElement,
  tabBounds: DOMRect,
  width: number,
  height: number,
) {
  const tabDrag = control.getAttribute('role') === 'tab'
  const element = document.createElement('div')
  if (tabDrag) {
    element.className = 'workspace-tab-drag-preview'
    element.textContent = control.textContent
    element.setAttribute('aria-hidden', 'true')
  }
  Object.assign(element.style, {
    position: 'fixed',
    pointerEvents: 'none',
    width: `${tabDrag ? tabBounds.width : width}px`,
    height: `${tabDrag ? tabBounds.height : height}px`,
  })
  return {
    element,
    // Tabs carry only their labels; panel/group handles carry live retained content.
    contentAnchor: tabDrag ? null : element,
    move(tab: { x: number; y: number }, panel: { x: number; y: number }) {
      const point = tabDrag ? tab : panel
      element.style.left = `${point.x}px`
      element.style.top = `${point.y}px`
    },
  }
}
function returnBounds(element: HTMLElement, id: string) {
  return id === WORKSPACE_DETAIL_ID ? null : chatBounds(element)
}
function markTab(
  element: HTMLElement,
  plane: HTMLElement | null,
  x: number,
  y: number,
  ignoredOwners: ReadonlySet<string>,
) {
  const tab = tabAt(element, plane, x, y, ignoredOwners)
  for (const control of tabControls(element, plane)) {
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
function panelLayout(element: HTMLElement, id: string): DockLayout | null {
  const panel = element.querySelector<HTMLElement>(`[data-panel-id="${CSS.escape(id)}"]`)
  const placement = panel?.dataset.placement
  if (
    !(
      panel &&
      (placement === 'main' ||
        placement === 'left' ||
        placement === 'right' ||
        placement === 'floating')
    )
  )
    return null
  return {
    placement,
    sidebarWidth: 480,
    floatingWidth: Number(panel.dataset.floatingWidth),
    floatingHeight: Number(panel.dataset.floatingHeight),
    floatingX: Number(panel.dataset.floatingX),
    floatingY: Number(panel.dataset.floatingY),
  }
}

function tabPlacement(element: HTMLElement, tab: HTMLElement, id: string) {
  if (tab.closest('.workspace-main-tabs')) return 'main'
  return panelLayout(element, id)?.placement
}
function dragGrabBounds(
  control: HTMLElement,
  initial: DOMRect,
  wholeGroup: boolean,
  placement: string | undefined,
) {
  // Tabs detach from their strip. Floating/sidebar group handles carry the entire
  // panel, preserving the pointer's offset in that panel rather than in the handle.
  const tabGrab = control.getAttribute('role') === 'tab' || (wholeGroup && placement === 'main')
  return tabGrab ? control.getBoundingClientRect() : initial
}
function insertAfter(tab: HTMLElement, x: number, y: number, placement: string) {
  const bounds = tab.getBoundingClientRect()
  return placement === 'main'
    ? x > bounds.left + bounds.width / 2
    : y > bounds.top + bounds.height / 2
}

function orderedPanelIds(
  element: HTMLElement,
  host: ReturnType<typeof useWorkspaceSurfaceHost>['host'],
  placement: 'main' | 'left' | 'right',
) {
  const ids = [
    ...element.querySelectorAll<HTMLElement>(`[data-panel-id][data-placement="${placement}"]`),
  ]
    .map((panel) => panel.dataset.panelId ?? '')
    .map((id) => host.groups.find(id)?.id ?? id)
  const order = host.order(placement)
  const rank = new Map(order.map((id, index) => [id, index]))
  return [...new Set(ids)].sort(
    (a, b) => (rank.get(a) ?? order.length) - (rank.get(b) ?? order.length),
  )
}

function draggedOwners(host: ReturnType<typeof useWorkspaceSurfaceHost>['host']) {
  const id = host.draggingId()
  if (!id) return new Set<string>()
  const group = host.groups.find(id)
  return new Set(group?.id === id ? [id, ...group.members] : [id])
}

export function WorkspaceSurfaceDropTarget({
  children,
  style,
  onPanelMove,
}: {
  children: ReactNode
  style: CSSProperties
  onPanelMove: (id: string, placement: SurfacePlacement, point: { x: number; y: number }) => void
}) {
  const { host, draggingId } = useWorkspaceSurfaceHost()
  const viewport = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const dropTarget = useRef<SurfacePlacement>('floating')
  const panelMove = useEffectEvent(onPanelMove)
  const reorderDrop = useEffectEvent(
    (element: HTMLElement, id: string, x: number, y: number, point: { x: number; y: number }) => {
      const tab = tabAt(element, host.portalPlane(), x, y, draggedOwners(host))
      for (const control of tabControls(element, host.portalPlane())) {
        control.removeAttribute('data-drop-before')
        control.removeAttribute('data-drop-after')
      }
      const target = tab?.dataset.workspaceTab
      if (!(tab && target)) return false
      const horizontalAfter = x > tab.getBoundingClientRect().left + tab.offsetWidth / 2
      if (host.groups.reorder(id, target, horizontalAfter)) return true
      const targetPanel = host.groups.find(target)?.id ?? target
      if (targetPanel === host.groups.find(id)?.id) return true
      const placement = tabPlacement(element, tab, targetPanel)
      if (!placement) return false
      if (placement === 'floating') {
        panelMove(id, placement, point)
        return true
      }
      const after = insertAfter(tab, x, y, placement)
      const ids = orderedPanelIds(element, host, placement)
      panelMove(id, placement, point)
      host.reorderPanels(placement, id, targetPanel, after, [...new Set([...ids, id])])
      return true
    },
  )
  useEffect(() => {
    const element = overlay.current
    const anchor = viewport.current
    if (anchor && !draggingId) {
      for (const tab of tabControls(anchor, host.portalPlane())) {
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
  }, [draggingId, host])
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const targetLayout = (id: string): DockLayout | null => {
      const group = host.groups.find(id)
      if (group) return group.layout
      const docked = panelLayout(element, id)
      if (docked) return docked
      const surface = host.snapshot().find((item) => item.id === id)
      if (!surface) return null
      return {
        placement: surface.placement === 'inline' ? 'floating' : surface.placement,
        sidebarWidth: 480,
        floatingWidth: surface.floatingWidth,
        floatingHeight: surface.floatingHeight,
        floatingX: surface.floatingX,
        floatingY: surface.floatingY,
      }
    }
    host.setGroupNext((id) => {
      const ids = [
        ...new Set(tabControls(element, host.portalPlane()).map((tab) => tab.dataset.workspaceTab)),
      ]
      const index = ids.indexOf(id)
      const target = [...ids.slice(index + 1), ...ids.slice(0, index)].find(
        (candidate) =>
          candidate &&
          candidate !== 'chat' &&
          candidate !== id &&
          (!host.groups.find(id) || host.groups.find(candidate)?.id !== host.groups.find(id)?.id),
      )
      if (!target) return
      const layout = targetLayout(target)
      if (!layout) return
      host.group(id, target, layout, false)
      host.selectMain(id)
    })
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
        const group = host.groups.find(id)
        const wholeGroup = group?.id === id
        const source =
          element.querySelector<HTMLElement>(`[data-panel-id="${CSS.escape(group?.id ?? id)}"]`) ??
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
            group?.layout.floatingWidth ??
              surface?.floatingWidth ??
              Number(source.dataset.floatingWidth),
            700,
          ),
        )
        const height = Math.min(
          bounds.height,
          previewSize(
            floating,
            initial.height,
            group?.layout.floatingHeight ??
              surface?.floatingHeight ??
              Number(source.dataset.floatingHeight),
            500,
          ),
        )
        const grabBounds = dragGrabBounds(control, initial, wholeGroup, source.dataset.placement)
        const grabX = Math.max(0, Math.min(width, startX - grabBounds.left))
        const grabY = Math.max(0, Math.min(height, startY - grabBounds.top))
        const preview = createDragPreview(control, grabBounds, width, height)
        let started = false,
          left = 0,
          top = 0,
          x = startX,
          y = startY
        let cleanupShield: (() => void) | null = null
        const hover = createGroupHover((tab) => {
          const target = tab.dataset.workspaceTab
          return Boolean(
            target &&
              target !== 'chat' &&
              target !== id &&
              (!group || host.groups.find(target)?.id !== group.id),
          )
        })
        const commitGroup = () => {
          const target = hover.target()
          if (!target) return false
          const layout = targetLayout(target)
          if (!layout) return false
          host.group(id, target, layout, wholeGroup)
          host.selectMain(wholeGroup && group ? group.selected : id)
          return true
        }
        const commitDrop = () => {
          if (commitGroup()) return
          const placement = dropPlacement(bounds, returnBounds(element, id), x, y)
          const point = {
            x: relativePosition(left, bounds.width, width),
            y: relativePosition(top, bounds.height, height),
          }
          if (reorderDrop(element, id, x, y, point)) return
          panelMove(id, placement, point)
        }
        let finished = false
        const finish = (save: boolean) => {
          if (finished) return
          finished = true
          cleanupShield?.()
          cancel = null
          if (!started) {
            hover.clear()
            host.endDrag()
            return finishClick(control, save)
          }
          if (save) {
            suppressDragClick()
            commitDrop()
          }
          hover.clear()
          preview.element.remove()
          host.endDrag()
        }
        const abort = () => finish(false)
        const activatePreview = () => {
          if (started) return
          started = true
          document.body.append(preview.element)
          host.beginDrag(id, preview.contentAnchor)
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
          preview.move(
            { x: x - grabX, y: y - grabY },
            { x: bounds.left + left, y: bounds.top + top },
          )
          dropTarget.current = dropPlacement(bounds, returnBounds(element, id), x, y)
          overlay.current?.setAttribute('data-target', dropTarget.current)
          markTab(element, host.portalPlane(), x, y, draggedOwners(host))
          hover.update(tabAt(element, host.portalPlane(), x, y, draggedOwners(host)))
        }
        cleanupShield = captureWorkspaceInput(control, pointerId, move, finish)
        cancel = abort
      },
      () => cancel?.(),
    )
    return () => {
      cancel?.()
      host.setDragStart(null)
      host.setGroupNext(null)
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
