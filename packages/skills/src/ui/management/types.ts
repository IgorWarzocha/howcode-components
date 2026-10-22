import type { SkillsRendererPort } from '@howaboua/howcode-sdk/skills-renderer'
import type { PiSkillsService } from '../../contracts.js'
import type { PiResourceInstallScope } from '../scope/types.js'
export type SkillsViewProps = SkillsRendererPort & {
  available: boolean
  service: PiSkillsService
}
export type InstallScope = PiResourceInstallScope
