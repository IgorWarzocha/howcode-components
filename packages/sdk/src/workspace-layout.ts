import type { DockLayout } from './workspace-dock.js'

type FloatingGeometry = Pick<
  DockLayout,
  'floatingWidth' | 'floatingHeight' | 'floatingX' | 'floatingY'
>

/** Structural typing permits feature metadata on inputs; layout never owns it. */
export function projectDockLayout(layout: DockLayout): DockLayout {
  return {
    placement: layout.placement,
    sidebarWidth: layout.sidebarWidth,
    floatingWidth: layout.floatingWidth,
    floatingHeight: layout.floatingHeight,
    floatingX: layout.floatingX,
    floatingY: layout.floatingY,
  }
}

export function inheritFloatingGeometry<T extends FloatingGeometry>(
  surface: T,
  layout?: FloatingGeometry,
): T {
  if (!layout) return surface
  return {
    ...surface,
    floatingWidth: layout.floatingWidth,
    floatingHeight: layout.floatingHeight,
    floatingX: layout.floatingX,
    floatingY: layout.floatingY,
  }
}
