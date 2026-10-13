import { SkillsHostContext } from './ui/host.js'
import { SkillsView } from './ui/management/skills-view.js'
import type { SkillsViewProps } from './ui/management/types.js'

export type { SkillsViewProps } from './ui/management/types.js'
export function SkillsManagementView(props: SkillsViewProps) {
  return (
    <SkillsHostContext value={props}>
      <SkillsView {...props} />
    </SkillsHostContext>
  )
}
