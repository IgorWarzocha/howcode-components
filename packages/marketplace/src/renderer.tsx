import type { PluginRendererContribution } from '@howaboua/howcode-sdk/plugins'
import { Settings } from './settings-view.js'

export default {
  settings: {
    label: 'Marketplace',
    description: 'Browse a Durable component catalogue and review packages before installation.',
    placement: 'tab',
    keywords: 'durable catalogue catalog packages install capabilities permissions',
    Content: Settings,
  },
} satisfies PluginRendererContribution
