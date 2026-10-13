import type { PiSkillsService } from '../../contracts.js'
import type { PiResourceInstallScope } from '../scope/types.js'
export type SkillsViewProps = {
  available: boolean
  service: PiSkillsService
  openUrl: (url: string) => Promise<boolean>
  useAgentsSkillsPaths: boolean
  onUseAgentsSkillsPathsChange: (enabled: boolean) => void
  directoryPath: string | null
  onSetDirectoryScopeActive: (active: boolean) => void
  onDirectoryTargetSelected?: (() => void) | undefined
  subscribeDirectoryTarget: (listener: () => void) => () => void
  onClose: () => void
}
export type InstallScope = PiResourceInstallScope
