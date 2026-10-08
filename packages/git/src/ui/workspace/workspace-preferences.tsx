import { useInstalledPlugin } from '@howaboua/howcode-sdk/installed-plugins'
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useMemo,
  useState,
} from 'react'

type WorkspacePreferences = {
  gitOpsFileTreeVisibilityByChat: Record<string, boolean>
  setGitOpsFileTreeVisibilityByChat: Dispatch<SetStateAction<Record<string, boolean>>>
  includeUntrackedDiffFilesByChat: Record<string, boolean>
  setIncludeUntrackedDiffFilesByChat: Dispatch<SetStateAction<Record<string, boolean>>>
}

function rejectUncomposedPreferenceWrite(): never {
  throw new Error('Git workspace preferences cannot change without a composed renderer.')
}
const absentPreferences: WorkspacePreferences = {
  gitOpsFileTreeVisibilityByChat: {},
  setGitOpsFileTreeVisibilityByChat: rejectUncomposedPreferenceWrite,
  includeUntrackedDiffFilesByChat: {},
  setIncludeUntrackedDiffFilesByChat: rejectUncomposedPreferenceWrite,
}
const WorkspacePreferencesContext = createContext<WorkspacePreferences | null>(null)

// Preferences outlive route presentations, including visits to core utility views.
export function GitWorkspacePreferencesProvider({
  children,
  retain,
}: {
  children: ReactNode
  retain: boolean
}) {
  const [gitOpsFileTreeVisibilityByChat, setGitOpsFileTreeVisibilityByChat] = useState<
    Record<string, boolean>
  >({})
  const [includeUntrackedDiffFilesByChat, setIncludeUntrackedDiffFilesByChat] = useState<
    Record<string, boolean>
  >({})
  const [previousRetain, setPreviousRetain] = useState(retain)
  if (previousRetain !== retain) {
    setPreviousRetain(retain)
    if (!retain) {
      setGitOpsFileTreeVisibilityByChat({})
      setIncludeUntrackedDiffFilesByChat({})
    }
  }
  const value = useMemo(
    () => ({
      gitOpsFileTreeVisibilityByChat,
      setGitOpsFileTreeVisibilityByChat,
      includeUntrackedDiffFilesByChat,
      setIncludeUntrackedDiffFilesByChat,
    }),
    [gitOpsFileTreeVisibilityByChat, includeUntrackedDiffFilesByChat],
  )
  return <WorkspacePreferencesContext value={value}>{children}</WorkspacePreferencesContext>
}

export function useGitWorkspacePreferences() {
  const preferences = useContext(WorkspacePreferencesContext)
  const installed = useInstalledPlugin('@howaboua/howcode-git')
  if (!preferences && installed)
    throw new Error('Installed Git renderer is missing its preferences provider.')
  return preferences ?? absentPreferences
}
