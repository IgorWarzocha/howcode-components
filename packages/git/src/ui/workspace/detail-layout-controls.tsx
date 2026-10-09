import { WORKSPACE_DETAIL_ID } from '@howaboua/howcode-sdk/workspace-drop-target'
import { WorkspaceSurfaceHeader } from '@howaboua/howcode-sdk/workspace-surfaces'
import type { useGitDetailLayout } from './detail-layout.js'
import './detail-layout-controls.css'

/** Git supplies its label; the SDK host owns placement and geometry. */
export function GitDetailLayoutControls({
  updateLayout,
  persistenceError,
}: ReturnType<typeof useGitDetailLayout>) {
  return (
    <WorkspaceSurfaceHeader
      id={WORKSPACE_DETAIL_ID}
      title="Git"
      onMove={(placement) =>
        updateLayout({ placement: placement === 'inline' ? 'floating' : placement })
      }
    >
      {persistenceError ? <p role="status">{persistenceError}</p> : null}
    </WorkspaceSurfaceHeader>
  )
}
