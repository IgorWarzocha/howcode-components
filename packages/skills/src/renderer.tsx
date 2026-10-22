import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import type { PiSkillsService } from './contracts.js'
import { SkillsManagementView } from './ui.js'

function Content({ host }: { host: PluginRendererHost; onOpenWorkspace: () => void }) {
  const port = host.skills
  if (!(port && host.enabled)) return null
  const service: PiSkillsService = {
    getSkillsSettings: (request) => host.request('getSkillsSettings', request ?? {}),
    updateSkillsSettings: (request) => host.request('updateSkillsSettings', request),
    searchPiSkills: (request) => host.request('searchPiSkills', request ?? {}),
    listConfiguredPiSkills: (request) => host.request('listConfiguredPiSkills', request ?? {}),
    installPiSkill: (request) => host.request('installPiSkill', request),
    removePiSkill: (request) => host.request('removePiSkill', request),
  }
  return <SkillsManagementView {...port} available={host.enabled} service={service} />
}

export default {
  component: {
    id: 'skills',
    views: ['skills'],
    selectedConversationViews: [],
    utilityViews: ['skills'],
    keybindings: [],
  },
  sidebarView: { label: 'Skills', Content },
} satisfies PluginRendererContribution
