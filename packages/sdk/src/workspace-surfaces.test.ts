import { describe, expect, it, vi } from 'vitest'
import {
  createWorkspaceLayoutSnapshot,
  parseWorkspaceLayoutSnapshot,
} from './workspace-layout-state.js'
import { createWorkspaceSurfaceHost, type WorkspaceSurface } from './workspace-surfaces.js'

// Anchors are opaque handles to the model; no renderer or DOM geometry is exercised.
const surface = (id: string): WorkspaceSurface => ({
  id,
  title: id,
  anchor: {} as HTMLElement,
  placement: 'inline',
  floatingX: 50,
  floatingY: 30,
  floatingWidth: 700,
  floatingHeight: 500,
  weight: 1,
})
const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve))

describe('workspace host layout lifecycle', () => {
  it('restores absent registrations without echo, retains unregister intentions and applies them on return', async () => {
    const source = createWorkspaceSurfaceHost()
    source.register(surface('a'))
    source.register(surface('b'))
    source.dispatchLayout({ type: 'group', id: 'a', target: 'b' })
    const saved = source.exportLayout()
    const host = createWorkspaceSurfaceHost(),
      listener = vi.fn()
    host.subscribeLayout(listener)
    host.restoreLayout(saved)
    await flush()
    expect(listener).not.toHaveBeenCalled()
    const unregister = host.register(surface('a'))
    host.register(surface('b'))
    await flush()
    expect(host.exportLayout()).toEqual(saved)
    expect(listener).not.toHaveBeenCalled()
    host.resize('a', { floatingWidth: 900 })
    unregister()
    await flush()
    expect(host.groups.find('a')?.members).toEqual(['b', 'a'])
    expect(host.exportLayout().panels.find((panel) => panel.id === 'a')?.layout.floatingWidth).toBe(
      900,
    )
    host.register(surface('a'))
    expect(host.snapshot().find((panel) => panel.id === 'a')?.floatingWidth).toBe(900)
    expect(() => parseWorkspaceLayoutSnapshot(host.exportLayout())).not.toThrow()
  })

  it('publishes semantic commits once, not anchor changes, split previews, unchanged metadata or hydration', async () => {
    const host = createWorkspaceSurfaceHost()
    host.register(surface('a'))
    host.register(surface('b'))
    host.dispatchLayout({ type: 'group', id: 'a', target: 'b' })
    await flush()
    const listener = vi.fn(),
      render = vi.fn()
    host.subscribeLayout(listener)
    host.subscribe(render)
    const group = host.groups.find('a')
    if (group?.tree.kind !== 'split') throw new Error('Missing split')
    host.setDockAnchor('a', null)
    host.previewSplit(group.id, group.tree.id, 0.3)
    expect(host.memberBounds('b')?.width).toBe(0.3)
    host.endSplitPreview()
    host.registerPanelLayout('a', 'a', surface('a'))
    await flush()
    expect(listener).not.toHaveBeenCalled()
    render.mockClear()
    host.registerPanelLayout('a', 'a', surface('a'))
    expect(render).not.toHaveBeenCalled()
    host.groups.split(group.id, group.tree.id, { ratio: 0.4 })
    host.setSidebarWidth('left', 600)
    await flush()
    expect(listener).toHaveBeenCalledTimes(1)
    host.restoreLayout(host.exportLayout())
    await flush()
    expect(listener).toHaveBeenCalledTimes(1)
    host.resetLayout()
    await flush()
    expect(host.groups.all()).toEqual([])
    expect(host.activeMain()).toBe('chat')
    expect(host.exportLayout().sidebarWidths).toEqual(createWorkspaceLayoutSnapshot().sidebarWidths)
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
