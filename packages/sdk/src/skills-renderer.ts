/** Host-owned directory selection and external navigation. */
export type SkillsRendererPort = {
  openUrl: (url: string) => Promise<boolean>
  directoryPath: string | null
  onSetDirectoryScopeActive: (active: boolean) => void
  onDirectoryTargetSelected?: (() => void) | undefined
  subscribeDirectoryTarget: (listener: () => void) => () => void
  onClose: () => void
}
