import type { PluginRendererContribution } from '@howaboua/howcode-sdk/plugins'
import { DashboardBranchSwitcher } from './directory-work/dashboard-branch-switcher.js'
import { ChatHistoryWorkspaceView } from './history/history-workspace-view.js'
import { SidebarNavigation } from './navigation.js'
import { SidebarProvider } from './sidebar-context.js'
import { stylesheet } from './sidebar-styles.js'

export { stylesheet }

export const renderer = {
  Provider: SidebarProvider,
  navigation: {
    label: 'Sidebar',
    Content: SidebarNavigation,
    History: ChatHistoryWorkspaceView,
    BranchSwitcher: DashboardBranchSwitcher,
  },
} satisfies PluginRendererContribution

export default renderer
