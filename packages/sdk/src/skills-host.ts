/** The host resolves global user paths; directory paths are relative to the selected folder. */
export type SkillsPathsHost = {
  sources: () => readonly {
    id: string
    label: string
    scope: 'user' | 'directory'
    path: string
  }[]
  readPreferences: () => string | undefined
  writePreferences: (json: string) => void
  /** Used only to seed feature preferences when no saved snapshot exists. */
  legacyInstallSourceIds: () => { user: string; directory: string }
}
