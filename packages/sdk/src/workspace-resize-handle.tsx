import { useEffect, useRef } from 'react'

export type ResizeGesture = {
  update: (x: number, y: number) => void
  finish: (commit: boolean) => void
}

export function captureWorkspaceInput(
  element: HTMLElement,
  pointerId: number,
  move: (pointer: PointerEvent) => void,
  finish: (commit: boolean) => void,
) {
  const shield = document.createElement('div')
  Object.assign(shield.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '100',
    cursor: getComputedStyle(element).cursor,
  })
  shield.setAttribute('aria-hidden', 'true')
  shield.setAttribute('data-workspace-resize-shield', '')
  // Opaque cross-process frames can swallow the pointer stream despite capture.
  document.body.append(shield)
  const release = (pointer: PointerEvent) => {
    if (pointer.pointerId === pointerId) finish(true)
  }
  const cancel = () => finish(false)
  const cancelWithKeyboard = (key: KeyboardEvent) => {
    if (key.key !== 'Escape') return
    key.preventDefault()
    key.stopPropagation()
    cancel()
  }
  window.addEventListener('pointermove', move, true)
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', cancel, true)
  window.addEventListener('blur', cancel)
  window.addEventListener('keydown', cancelWithKeyboard, true)
  return () => {
    shield.remove()
    window.removeEventListener('pointermove', move, true)
    window.removeEventListener('pointerup', release, true)
    window.removeEventListener('pointercancel', cancel, true)
    window.removeEventListener('blur', cancel)
    window.removeEventListener('keydown', cancelWithKeyboard, true)
  }
}

/** Host geometry previews are imperative; semantic dimensions commit once on release. */
export function WorkspaceResizeHandle({
  label,
  className,
  begin,
}: {
  label: string
  className: string
  begin: (element: HTMLElement) => ResizeGesture | null
}) {
  const gesture = useRef<{
    operation: ResizeGesture
    x: number
    y: number
    cleanup: () => void
  } | null>(null)
  const finish = (commit: boolean) => {
    const active = gesture.current
    gesture.current = null
    if (!active) return
    active.cleanup()
    active.operation.finish(commit)
  }
  useEffect(
    () => () => {
      const active = gesture.current
      gesture.current = null
      active?.cleanup()
      active?.operation.finish(false)
    },
    [],
  )
  return (
    <button
      type="button"
      aria-label={label}
      title="Drag to resize; arrow keys resize"
      className={`workspace-resize ${className}`}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary || gesture.current) return
        const operation = begin(event.currentTarget)
        if (!operation) return
        event.preventDefault()
        event.currentTarget.focus({ preventScroll: true })
        const pointerId = event.pointerId
        const move = (pointer: PointerEvent) => {
          if (pointer.pointerId !== pointerId) return
          if (pointer.buttons === 0) {
            finish(false)
            return
          }
          const active = gesture.current
          active?.operation.update(pointer.clientX - active.x, pointer.clientY - active.y)
        }
        gesture.current = {
          operation,
          x: event.clientX,
          y: event.clientY,
          cleanup: captureWorkspaceInput(event.currentTarget, pointerId, move, finish),
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          finish(false)
          return
        }
        const directions: Record<string, { x: number; y: number }> = {
          ArrowLeft: { x: -1, y: 0 },
          ArrowRight: { x: 1, y: 0 },
          ArrowUp: { x: 0, y: -1 },
          ArrowDown: { x: 0, y: 1 },
        }
        const direction = directions[event.key]
        if (!direction || gesture.current) return
        event.preventDefault()
        const operation = begin(event.currentTarget)
        if (!operation) return
        const step = event.shiftKey ? 5 : 20
        operation.update(direction.x * step, direction.y * step)
        operation.finish(true)
      }}
    />
  )
}
