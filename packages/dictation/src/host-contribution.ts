import type { PluginHostContribution } from '@howaboua/howcode-sdk/plugins'
export default {
  create: ({ request }) => ({
    getSettings: () => request('getSettings', {}),
    updateSettings: (payload: unknown) => request('updateSettings', payload),
    getDictationState: () => request('getDictationState', {}),
    listDictationModels: () => request('listDictationModels', {}),
    installDictationModel: (payload: unknown) => request('installDictationModel', payload),
    removeDictationModel: (payload: unknown) => request('removeDictationModel', payload),
    transcribeDictation: (payload: unknown) => request('transcribeDictation', payload),
  }),
} satisfies PluginHostContribution
