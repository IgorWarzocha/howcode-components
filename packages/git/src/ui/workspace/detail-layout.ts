import { WORKSPACE_DETAIL_ID } from '@howaboua/howcode-sdk/workspace-drop-target'
import { useWorkspaceSurfaceHost } from '@howaboua/howcode-sdk/workspace-surfaces'
import { useEffect } from 'react'

export type GitDetailPlacement = 'main' | 'left' | 'right' | 'floating'
type GitDetailLayout = {
  placement: GitDetailPlacement
  sidebarWidth: number
  floatingWidth: number
  floatingHeight: number
  floatingX: number
  floatingY: number
}
const defaultLayout: GitDetailLayout = {
  placement: 'main',
  sidebarWidth: 480,
  floatingWidth: 800,
  floatingHeight: 560,
  floatingX: 100,
  floatingY: 0,
}

export function isGitDetailPlacement(value: string): value is GitDetailPlacement {
  return value === 'main' || value === 'left' || value === 'right' || value === 'floating'
}

/** Layout is independent of detail demand: moving never changes the stream identity. */
export function useGitDetailLayout() {
  const { host } = useWorkspaceSurfaceHost()
  useEffect(() => host.registerPanelLayout(WORKSPACE_DETAIL_ID, 'Git', defaultLayout), [host])
  const saved = host.panelLayout(WORKSPACE_DETAIL_ID)
  const current = host.groups.find(WORKSPACE_DETAIL_ID)?.layout ?? saved?.layout ?? defaultLayout
  const layout: GitDetailLayout = {
    ...current,
    placement: current.placement === 'inline' ? 'floating' : current.placement,
  }
  const updateLayout = (patch: Partial<GitDetailLayout>) => {
    host.registerPanelLayout(WORKSPACE_DETAIL_ID, 'Git', defaultLayout)
    const { placement, ...geometry } = patch
    if (placement !== undefined)
      host.dispatchLayout({ type: 'move', id: WORKSPACE_DETAIL_ID, placement })
    if (Object.keys(geometry).length > 0)
      host.dispatchLayout({ type: 'resize', id: WORKSPACE_DETAIL_ID, patch: geometry })
  }
  // The consuming host owns per-chat/default persistence and its error presentation.
  return { layout, updateLayout, persistenceError: null }
}
