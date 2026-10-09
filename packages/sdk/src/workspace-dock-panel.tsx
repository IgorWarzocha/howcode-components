import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { RetainedSurfaceLayer } from './retained-surface-layer.js'
import type { DockLayout } from './workspace-dock.js'
import type { WorkspaceGroup } from './workspace-groups.js'
import { type ResizeGesture, WorkspaceResizeHandle } from './workspace-resize-handle.js'
import { projectSplits } from './workspace-splits.js'
import { useWorkspaceSurfaceHost } from './workspace-surfaces.js'

export type DockPanel = {
  id: string
  title: string
  layout: DockLayout
  weight: number
  content: ReactNode
}
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
type Corner = 'nw' | 'ne' | 'sw' | 'se'
const corners: Corner[] = ['nw', 'ne', 'sw', 'se']
const cornerNames = { nw: 'top left', ne: 'top right', sw: 'bottom left', se: 'bottom right' }

function resizeAxis(
  start: number,
  size: number,
  delta: number,
  extent: number,
  min: number,
  max: number,
  leading: boolean,
) {
  if (leading) {
    const end = start + size
    const next = clamp(start + delta, Math.max(0, end - max), end - Math.min(min, end))
    return { start: next, size: end - next }
  }
  return {
    start,
    size: clamp(size + delta, Math.min(min, extent - start), Math.min(max, extent - start)),
  }
}

function floatingResize(
  element: HTMLElement,
  corner: Corner,
  commit: (patch: Partial<DockLayout>) => void,
): ResizeGesture | null {
  const frame = element.closest('section')
  const bounds = frame?.getBoundingClientRect()
  const parent = frame?.parentElement?.getBoundingClientRect()
  if (!(frame && bounds && parent)) return null
  const original = frame.style.cssText
  let left = bounds.left - parent.left,
    top = bounds.top - parent.top
  let width = bounds.width,
    height = bounds.height
  return {
    update: (x, y) => {
      const horizontal = resizeAxis(
        bounds.left - parent.left,
        bounds.width,
        x,
        parent.width,
        280,
        1440,
        corner.includes('w'),
      )
      const vertical = resizeAxis(
        bounds.top - parent.top,
        bounds.height,
        y,
        parent.height,
        240,
        1000,
        corner.includes('n'),
      )
      left = horizontal.start
      width = horizontal.size
      top = vertical.start
      height = vertical.size
      Object.assign(frame.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
      })
    },
    finish: (save) => {
      frame.style.cssText = original
      if (save)
        commit({
          floatingWidth: width,
          floatingHeight: height,
          floatingX: parent.width > width ? (left / (parent.width - width)) * 100 : 0,
          floatingY: parent.height > height ? (top / (parent.height - height)) * 100 : 0,
        })
    },
  }
}

function splitResize(
  element: HTMLElement,
  panel: DockPanel,
  next: DockPanel,
  commit: (panel: DockPanel, weight: number) => void,
): ResizeGesture | null {
  const frame = element.closest('section')
  const parent = frame?.parentElement
  const neighbor = parent?.querySelector<HTMLElement>(`[data-panel-id="${CSS.escape(next.id)}"]`)
  if (!(frame && parent && neighbor)) return null
  const a = frame.getBoundingClientRect(),
    b = neighbor.getBoundingClientRect()
  const top = a.top - parent.getBoundingClientRect().top
  const firstStyle = frame.style.cssText,
    secondStyle = neighbor.style.cssText
  const combined = a.height + b.height
  let height = a.height
  return {
    update: (_x, y) => {
      height = clamp(
        a.height + y,
        Math.min(100, combined / 3),
        combined - Math.min(100, combined / 3),
      )
      frame.style.height = `${height}px`
      neighbor.style.top = `${top + height}px`
      neighbor.style.height = `${combined - height}px`
    },
    finish: (save) => {
      frame.style.cssText = firstStyle
      neighbor.style.cssText = secondStyle
      if (save) {
        const weight = panel.weight + next.weight
        commit(panel, (weight * height) / combined)
        commit(next, (weight * (combined - height)) / combined)
      }
    },
  }
}

function stackBounds(panel: DockPanel, siblings: DockPanel[]) {
  const index = siblings.indexOf(panel)
  const total = siblings.reduce((sum, item) => sum + item.weight, 0)
  const before = siblings.slice(0, index).reduce((sum, item) => sum + item.weight, 0)
  return {
    top: `calc(var(--workspace-tab-height) + (100% - var(--workspace-tab-height) - var(--workspace-footer-inset)) * ${before / total})`,
    height: `calc((100% - var(--workspace-tab-height) - var(--workspace-footer-inset)) * ${panel.weight / total})`,
  }
}

function panelStyle(
  panel: DockPanel,
  siblings: DockPanel[],
  narrowSiblings: DockPanel[],
  selected: string,
): CSSProperties & {
  '--workspace-panel-top'?: string
  '--workspace-panel-height'?: string
  '--workspace-narrow-top'?: string
  '--workspace-narrow-height'?: string
} {
  const { layout } = panel
  if (layout.placement === 'main') return { display: selected === panel.id ? 'flex' : 'none' }
  if (layout.placement === 'floating')
    return {
      left: `calc((100% - min(${layout.floatingWidth}px, 100%)) * ${layout.floatingX / 100})`,
      top: `calc((100% - min(${layout.floatingHeight}px, 100%)) * ${layout.floatingY / 100})`,
      width: `min(${layout.floatingWidth}px, 100%)`,
      height: `min(${layout.floatingHeight}px, 100%)`,
    }
  const wide = stackBounds(panel, siblings)
  const narrow = stackBounds(panel, narrowSiblings)
  return {
    '--workspace-panel-top': wide.top,
    '--workspace-panel-height': wide.height,
    '--workspace-narrow-top': narrow.top,
    '--workspace-narrow-height': narrow.height,
  }
}

function frameStyle(
  panel: DockPanel,
  geometryPanel: DockPanel,
  siblings: DockPanel[],
  narrowSiblings: DockPanel[],
  selected: string,
  grouped: boolean,
): CSSProperties {
  const sidebar = panel.layout.placement === 'left' || panel.layout.placement === 'right'
  return {
    ...panelStyle(
      geometryPanel,
      siblings,
      narrowSiblings,
      grouped && selected === panel.id ? geometryPanel.id : selected,
    ),
    ...(grouped && selected !== panel.id ? { visibility: 'hidden' } : {}),
    '--workspace-wide-split-space':
      sidebar && siblings.indexOf(geometryPanel) < siblings.length - 1 ? 1 : 0,
    '--workspace-narrow-split-space':
      sidebar && narrowSiblings.indexOf(geometryPanel) < narrowSiblings.length - 1 ? 1 : 0,
  } as CSSProperties
}

export function WorkspaceDockPanel({
  panel,
  siblings,
  narrowSiblings,
  selected,
  resize,
  setWeight,
  zIndex,
  controlsLayer,
  onActivate,
  geometryPanel = panel,
  grouped = false,
  groupChrome = null,
  visibleIds,
  visibleGroup,
}: {
  panel: DockPanel
  siblings: DockPanel[]
  narrowSiblings: DockPanel[]
  selected: string
  resize: (panel: DockPanel, patch: Partial<DockLayout>) => void
  setWeight: (panel: DockPanel, weight: number) => void
  zIndex: number
  controlsLayer: number
  onActivate: () => void
  geometryPanel?: DockPanel
  grouped?: boolean
  groupChrome?: ReactNode
  visibleIds: ReadonlySet<string>
  visibleGroup?: WorkspaceGroup | undefined
}) {
  const { host, portalPlane } = useWorkspaceSurfaceHost()
  const [frame, setFrame] = useState<HTMLElement | null>(null)
  const placement = panel.layout.placement
  const chrome = Boolean(groupChrome)
  useEffect(() => {
    if (!(chrome && frame)) return
    host.setDockAnchor(panel.id, frame)
    return () => host.setDockAnchor(panel.id, null)
  }, [host, panel.id, frame, chrome])
  // Group gestures mutate one geometry owner. Every visible content layer tracks
  // that live frame; member frames retain identity, not a second geometry runtime.
  const contentAnchor = grouped ? host.dockAnchor(geometryPanel.id) : frame
  const previewAnchor = host.previewAnchor(panel.id)
  const detachedPreview = previewAnchor && host.draggingId() === panel.id
  const projectRegion = grouped && !detachedPreview
  return (
    <section
      ref={setFrame}
      onPointerDownCapture={onActivate}
      aria-label={panel.title}
      data-panel-id={panel.id}
      data-floating-width={panel.layout.floatingWidth}
      data-floating-height={panel.layout.floatingHeight}
      data-floating-x={panel.layout.floatingX}
      data-floating-y={panel.layout.floatingY}
      data-placement={placement}
      className="workspace-detail-host workspace-detail-anchor"
      style={frameStyle(panel, geometryPanel, siblings, narrowSiblings, selected, grouped)}
    >
      {portalPlane && !groupChrome
        ? createPortal(
            <RetainedSurfaceLayer
              owner={panel.id}
              anchor={previewAnchor ?? contentAnchor}
              hidden={grouped && selected !== panel.id && !previewAnchor}
              zIndex={zIndex}
              insetTop={grouped && placement !== 'main' ? 36 : 0}
              getRegion={() =>
                projectRegion ? host.memberBounds(panel.id, visibleIds) : undefined
              }
              onActivate={onActivate}
            >
              <section className="workspace-panel-visual" data-placement={placement}>
                <div
                  className="workspace-panel-content"
                  style={{ marginBottom: 'calc(8px * var(--workspace-panel-split-space, 0))' }}
                >
                  {panel.content}
                </div>
              </section>
            </RetainedSurfaceLayer>,
            portalPlane,
          )
        : null}
      <WorkspaceGroupChrome
        panel={panel}
        frame={frame}
        controlsLayer={controlsLayer}
        group={visibleGroup}
        visibleIds={visibleIds}
      >
        {groupChrome}
      </WorkspaceGroupChrome>
      {grouped ? null : (
        <WorkspacePanelResizeControls
          panel={geometryPanel}
          frame={frame}
          siblings={siblings}
          narrowSiblings={narrowSiblings}
          resize={resize}
          setWeight={setWeight}
          controlsLayer={controlsLayer}
          onActivate={onActivate}
        />
      )}
    </section>
  )
}

function WorkspaceGroupChrome({
  panel,
  frame,
  controlsLayer,
  children,
  group,
  visibleIds,
}: {
  panel: DockPanel
  frame: HTMLElement | null
  controlsLayer: number
  children: ReactNode
  group: WorkspaceGroup | undefined
  visibleIds: ReadonlySet<string>
}) {
  const { host, portalPlane } = useWorkspaceSurfaceHost()
  if (!(children && group && portalPlane)) return null
  const insetTop = panel.layout.placement === 'main' ? 0 : 36
  return createPortal(
    <RetainedSurfaceLayer
      owner={panel.id}
      anchor={host.previewAnchor(panel.id) ?? frame}
      zIndex={controlsLayer}
      controls
    >
      {insetTop > 0 ? children : null}
      <WorkspaceGroupSplitControls
        group={group}
        frame={frame}
        insetTop={insetTop}
        visibleIds={visibleIds}
      />
    </RetainedSurfaceLayer>,
    portalPlane,
  )
}

function WorkspaceGroupSplitControls({
  group,
  frame,
  insetTop,
  visibleIds,
}: {
  group: WorkspaceGroup
  frame: HTMLElement | null
  insetTop: number
  visibleIds: ReadonlySet<string>
}) {
  const { host } = useWorkspaceSurfaceHost()
  const controls = useRef<HTMLDivElement>(null)
  const updateGuides = () => {
    for (const { node, bounds } of host.splitProjection(group.id, visibleIds)?.splits ?? []) {
      const region = controls.current?.querySelector<HTMLElement>(
        `[data-workspace-split-region="${CSS.escape(node.id)}"]`,
      )
      if (!region) continue
      Object.assign(region.style, {
        left: `${bounds.x * 100}%`,
        top: `calc(${insetTop}px + (100% - ${insetTop}px) * ${bounds.y})`,
        width: `${bounds.width * 100}%`,
        height: `calc((100% - ${insetTop}px) * ${bounds.height})`,
      })
      const divider = region.firstElementChild
      if (divider instanceof HTMLElement)
        divider.style[node.axis === 'horizontal' ? 'left' : 'top'] = `${node.ratio * 100}%`
    }
  }
  return (
    <div ref={controls} className="workspace-nested-split-controls">
      {projectSplits(group.tree).splits.map(({ node, bounds }) => {
        const horizontal = node.axis === 'horizontal'
        return (
          <div
            key={node.id}
            className="workspace-nested-split-region"
            data-workspace-split-region={node.id}
            style={{
              left: `${bounds.x * 100}%`,
              top: `calc(${insetTop}px + (100% - ${insetTop}px) * ${bounds.y})`,
              width: `${bounds.width * 100}%`,
              height: `calc((100% - ${insetTop}px) * ${bounds.height})`,
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: horizontal ? `${node.ratio * 100}%` : 0,
                top: horizontal ? 0 : `${node.ratio * 100}%`,
                width: horizontal ? 0 : '100%',
                height: horizontal ? '100%' : 0,
              }}
            >
              <WorkspaceResizeHandle
                label={`Resize ${node.axis} split`}
                className={`workspace-nested-resize workspace-nested-resize-${node.axis}`}
                begin={(element) => {
                  const extent = element.parentElement?.parentElement?.getBoundingClientRect()
                  if (!(extent && frame)) return null
                  let ratio = node.ratio
                  return {
                    update: (x, y) => {
                      ratio = Math.max(
                        0.1,
                        Math.min(
                          0.9,
                          node.ratio + (horizontal ? x / extent.width : y / extent.height),
                        ),
                      )
                      host.previewSplit(group.id, node.id, ratio)
                      updateGuides()
                    },
                    finish: (save) => {
                      host.endSplitPreview()
                      updateGuides()
                      if (save) host.groups.split(group.id, node.id, { ratio })
                    },
                  }
                }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function WorkspacePanelResizeControls({
  panel,
  frame,
  siblings,
  narrowSiblings,
  resize,
  setWeight,
  controlsLayer,
  onActivate,
}: {
  panel: DockPanel
  frame: HTMLElement | null
  siblings: DockPanel[]
  narrowSiblings: DockPanel[]
  resize: (panel: DockPanel, patch: Partial<DockLayout>) => void
  setWeight: (panel: DockPanel, weight: number) => void
  controlsLayer: number
  onActivate: () => void
}) {
  const { host, portalPlane } = useWorkspaceSurfaceHost()
  const placement = panel.layout.placement
  const sidebar = placement === 'left' || placement === 'right'
  return (
    <>
      {placement === 'floating' && portalPlane
        ? createPortal(
            <RetainedSurfaceLayer
              owner={panel.id}
              anchor={host.previewAnchor(panel.id) ?? frame}
              zIndex={controlsLayer}
              controls
              onActivate={onActivate}
            >
              {corners.map((corner) => (
                <WorkspaceResizeHandle
                  key={corner}
                  label={`Resize ${panel.title} ${cornerNames[corner]} corner`}
                  className={`workspace-resize-corner workspace-resize-corner-${corner}`}
                  begin={() =>
                    frame ? floatingResize(frame, corner, (patch) => resize(panel, patch)) : null
                  }
                />
              ))}
            </RetainedSurfaceLayer>,
            portalPlane,
          )
        : null}
      {sidebar && portalPlane
        ? createPortal(
            <RetainedSurfaceLayer owner={panel.id} anchor={frame} zIndex={controlsLayer} controls>
              {[
                { collection: siblings, mode: 'wide' },
                { collection: narrowSiblings, mode: 'narrow' },
              ].map(({ collection, mode }) => {
                const next = collection[collection.indexOf(panel) + 1]
                return next ? (
                  <WorkspaceResizeHandle
                    key={mode}
                    label={`Resize between ${panel.title} and ${next.title}`}
                    className={`workspace-resize-split workspace-resize-split-${mode}`}
                    begin={() => (frame ? splitResize(frame, panel, next, setWeight) : null)}
                  />
                ) : null
              })}
            </RetainedSurfaceLayer>,
            portalPlane,
          )
        : null}
    </>
  )
}

export function WorkspaceSidebarResize({
  side,
  width,
  commit,
}: {
  side: 'left' | 'right'
  width: number
  commit: (width: number) => void
}) {
  const { portalPlane } = useWorkspaceSurfaceHost()
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null)
  return (
    <div ref={setAnchor} className="workspace-sidebar-resize-anchor">
      {portalPlane
        ? createPortal(
            <RetainedSurfaceLayer anchor={anchor} zIndex={30} controls>
              <WorkspaceResizeHandle
                label={`Resize ${side} sidebar`}
                className={`workspace-resize-sidebar workspace-resize-${side}`}
                begin={() => {
                  const dock = anchor?.parentElement
                  if (!dock) return null
                  const bounds = dock.getBoundingClientRect()
                  const property = `--workspace-${side}-width`
                  const original = dock.style.getPropertyValue(property)
                  const start = Math.min(width, bounds.width * 0.45)
                  let next = start
                  return {
                    update: (x) => {
                      next = clamp(
                        start + (side === 'left' ? x : -x),
                        Math.min(280, bounds.width * 0.45),
                        Math.min(960, bounds.width * 0.45),
                      )
                      dock.style.setProperty(property, `${next}px`)
                    },
                    finish: (save) => {
                      dock.style.setProperty(property, original)
                      if (save) commit(next)
                    },
                  }
                }}
              />
            </RetainedSurfaceLayer>,
            portalPlane,
          )
        : null}
    </div>
  )
}
