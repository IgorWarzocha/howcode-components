import { cn } from '@howaboua/howcode-sdk/utils/cn'

const mainPanelClass =
  'min-h-0 overflow-y-scroll overflow-x-hidden pt-1.5 [scrollbar-gutter:stable_both-edges]'

import type { SidebarHistoryProps } from '@howaboua/howcode-sdk/sidebar-worktrees'
import { useDirectoryGitStates } from '../directory-work/useDirectoryGitStates.js'
import { useSidebarTools } from '../sidebar-context.js'

const WORKSPACE_EDGE_PADDING_CLASS = 'px-[clamp(0.5rem,2.5vw,1.25rem)]'

import { DirectoryChatHistoryView } from './chat-history-view.js'

export function ChatHistoryWorkspaceView(props: SidebarHistoryProps) {
  const tools = useSidebarTools()
  const directory =
    tools.directories.find((candidate) => candidate.id === tools.selectedDirectoryId) ?? null
  const states = useDirectoryGitStates(directory ? [directory] : [], null)
  const git = directory ? states.get(directory.id) : null
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      <div
        className={cn(
          'motion-terminal-drawer-offset absolute inset-x-0 top-0 overflow-hidden',
          WORKSPACE_EDGE_PADDING_CLASS,
        )}
        style={{ bottom: '0px' }}
      >
        <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] gap-3 overflow-hidden">
          <main className={mainPanelClass}>
            <DirectoryChatHistoryView
              {...props}
              directory={directory}
              directories={tools.directories}
              currentBranch={git?.isGitRepo ? git.branch : null}
              onAction={tools.onAction}
            />
          </main>
        </div>
      </div>
    </div>
  )
}
