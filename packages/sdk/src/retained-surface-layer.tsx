import { type ReactNode, useEffect, useRef } from 'react'

// A stable fixed layer changes bounds, never reparents an iframe (DOM reparenting resets its browsing context).
export function RetainedSurfaceLayer({
  anchor,
  children,
}: {
  anchor: HTMLElement | null
  children: ReactNode
}) {
  const layer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = layer.current
    if (!(anchor && element)) return
    const update = () => {
      const bounds = anchor.getBoundingClientRect()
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
      element.style.left = `${bounds.left}px`
      element.style.top = `${bounds.top}px`
      element.style.width = `${bounds.width}px`
      element.style.height = `${bounds.height}px`
      element.style.clipPath = `inset(${Math.max(0, top - bounds.top)}px ${Math.max(0, bounds.right - right)}px ${Math.max(0, bounds.bottom - bottom)}px ${Math.max(0, left - bounds.left)}px)`
      element.style.visibility =
        bottom <= top || right <= left || !anchor.isConnected ? 'hidden' : 'visible'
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
  }, [anchor])
  return (
    <div
      ref={layer}
      style={{ position: 'fixed', zIndex: 25, visibility: 'hidden', overflow: 'hidden' }}
    >
      {children}
    </div>
  )
}
