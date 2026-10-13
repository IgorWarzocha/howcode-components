import type { PluginRendererContribution } from '@howaboua/howcode-sdk/plugins'

export const terminalComponent = {
  id: 'terminal',
  views: [],
  selectedConversationViews: [],
  utilityViews: [],
  keybindings: [
    { id: 'terminal.toggle', layer: 'settings' },
    { id: 'terminal.focus', renderer: true, layer: 'modal' },
    {
      id: 'terminal.clear',
      renderer: true,
      allowFromTextInput: ({ terminalVisible }) => terminalVisible,
    },
  ] satisfies NonNullable<PluginRendererContribution['component']>['keybindings'],
} as const
