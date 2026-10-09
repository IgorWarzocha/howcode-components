import type { CSSProperties, ReactNode } from 'react'
import { WorkspaceSurfaceDropTarget } from './workspace-surfaces.js'
import './workspace-dock.css'

export type DockLayout = {
  placement: 'main' | 'left' | 'right' | 'floating'
  sidebarWidth: number
  floatingWidth: number
  floatingHeight: number
  floatingX: number
  floatingY: number
}
/** The host owns geometry; feature content and its running resources remain feature-owned. */
export function WorkspaceDock({
  children,
  detail,
  layout,
  footerInset,
  detailLabel = 'Workspace detail',
}: {
  children: ReactNode
  detail: ReactNode
  layout: DockLayout
  footerInset: number
  detailLabel?: string
}) {
  const placement = detail ? layout.placement : 'main'
  const style = {
    '--workspace-footer-inset': `${footerInset}px`,
    gridTemplateColumns:
      placement === 'left'
        ? `min(${layout.sidebarWidth}px, 65%) minmax(0, 1fr)`
        : placement === 'right'
          ? `minmax(0, 1fr) min(${layout.sidebarWidth}px, 65%)`
          : 'minmax(0, 1fr)',
  } satisfies CSSProperties & { '--workspace-footer-inset': string }
  return (
    <WorkspaceSurfaceDropTarget
      className="workspace-dock relative grid h-full min-h-0 min-w-0 gap-3 overflow-clip"
      placement={placement}
      style={style}
    >
      <div className="workspace-content-column relative min-h-0 min-w-0" style={{ gridRow: 1 }}>
        {children}
      </div>
      {detail ? (
        <section
          aria-label={detailLabel}
          className="workspace-detail-host flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[color:var(--border)] bg-[color:var(--panel)]"
          style={{
            gridRow: 1,
            ...(placement === 'main'
              ? { position: 'absolute', insetInline: 0, top: 0, bottom: footerInset }
              : {}),
            ...(placement === 'floating'
              ? {
                  position: 'absolute',
                  left: `calc((100% - min(${layout.floatingWidth}px, 100%)) * ${layout.floatingX / 100})`,
                  top: `calc((100% - min(${layout.floatingHeight}px, 100%)) * ${layout.floatingY / 100})`,
                  zIndex: 20,
                  width: `min(${layout.floatingWidth}px, 100%)`,
                  height: `min(${layout.floatingHeight}px, 100%)`,
                  boxShadow: 'var(--shadow)',
                }
              : {}),
          }}
        >
          {detail}
        </section>
      ) : null}
    </WorkspaceSurfaceDropTarget>
  )
}
