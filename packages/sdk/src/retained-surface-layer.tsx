import { type ReactNode, useEffect, useEffectEvent, useRef } from 'react'
import { fullSplitBounds, type SplitBounds } from './workspace-splits.js'

function clippedBounds(anchor: HTMLElement, bounds: DOMRect) {
  let top = Math.max(0, bounds.top),
    bottom = Math.min(window.innerHeight, bounds.bottom)
  let left = Math.max(0, bounds.left),
    right = Math.min(window.innerWidth, bounds.right)
  for (let parent = anchor.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent)
    const box = parent.getBoundingClientRect()
    if (style.overflowY !== 'visible') {
      top = Math.max(top, box.top)
      bottom = Math.min(bottom, box.bottom)
    }
    if (style.overflowX !== 'visible') {
      left = Math.max(left, box.left)
      right = Math.min(right, box.right)
    }
  }
  return { top, bottom, left, right }
}

// A stable fixed layer changes bounds, never reparents an iframe (DOM reparenting resets its browsing context).
export function RetainedSurfaceLayer({
  anchor,
  children,
  zIndex = 10,
  onActivate,
  controls = false,
  insetTop = 0,
  owner,
  hidden = false,
  region = fullSplitBounds,
  getRegion,
}: {
  anchor: HTMLElement | null
  children: ReactNode
  zIndex?: number
  onActivate?: () => void
  controls?: boolean
  insetTop?: number
  owner?: string
  hidden?: boolean
  region?: SplitBounds | undefined
  getRegion?: () => SplitBounds | undefined
}) {
  const layer = useRef<HTMLDivElement>(null)
  const activate = useEffectEvent(() => onActivate?.())
  const currentRegion = useEffectEvent(() => getRegion?.() ?? region)
  useEffect(() => {
    const element = layer.current
    if (!element) return
    if (!anchor || hidden) {
      element.style.visibility = 'hidden'
      return
    }
    let focused: Element | null = null
    const update = () => {
      const nextFocus = document.activeElement
      if (nextFocus !== focused) {
        focused = nextFocus
        if (nextFocus instanceof HTMLIFrameElement && element.contains(nextFocus)) activate()
      }
      const actual = anchor.getBoundingClientRect()
      const area = currentRegion()
      const bounds = new DOMRect(
        actual.left + actual.width * area.x,
        actual.top + insetTop + Math.max(0, actual.height - insetTop) * area.y,
        actual.width * area.width,
        Math.max(0, actual.height - insetTop) * area.height,
      )
      const { top, bottom, left, right } = clippedBounds(anchor, bounds)
      element.style.left = `${bounds.left}px`
      element.style.top = `${bounds.top}px`
      element.style.width = `${bounds.width}px`
      element.style.height = `${bounds.height}px`
      element.style.clipPath = `inset(${Math.max(0, top - bounds.top)}px ${Math.max(0, bounds.right - right)}px ${Math.max(0, bounds.bottom - bottom)}px ${Math.max(0, left - bounds.left)}px)`
      const anchorStyle = getComputedStyle(anchor)
      element.style.visibility =
        bottom <= top || right <= left || !anchor.isConnected || anchorStyle.visibility === 'hidden'
          ? 'hidden'
          : 'visible'
      for (const property of [
        '--workspace-tab-height',
        '--workspace-footer-inset',
        '--workspace-left-width',
        '--workspace-right-width',
        '--workspace-split-wide-display',
        '--workspace-split-narrow-display',
        '--workspace-sidebar-display',
        '--workspace-panel-split-space',
      ]) {
        element.style.setProperty(property, anchorStyle.getPropertyValue(property))
      }
    }
    update()
    // Ancestor layout and docking gestures can move an anchor without resizing it.
    let frame = 0
    const track = () => {
      update()
      frame = requestAnimationFrame(track)
    }
    frame = requestAnimationFrame(track)
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [anchor, insetTop, hidden])
  return (
    <div
      ref={layer}
      data-workspace-owner={owner}
      onPointerDownCapture={onActivate}
      onFocusCapture={onActivate}
      style={{
        position: 'fixed',
        zIndex,
        visibility: 'hidden',
        overflow: 'hidden',
        pointerEvents: controls ? 'none' : 'auto',
      }}
    >
      {children}
    </div>
  )
}
