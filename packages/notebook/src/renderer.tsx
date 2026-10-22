import type { PluginRendererContribution } from '@howaboua/howcode-sdk/plugins'
import { Settings } from './settings-view.js'

export default {
  settings: {
    label: 'Notebook',
    description: 'Journal retention and recovery checkpoint cleanup.',
    keywords: 'storage recovery journals checkpoints retention',
    Content: Settings,
  },
} satisfies PluginRendererContribution
