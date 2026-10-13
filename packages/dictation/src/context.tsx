import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useEffect, useMemo, useState } from 'react'
import type { DictationService, DictationSettings } from './contracts.js'

export function useDictation(host: PluginRendererHost) {
  const service = useMemo<DictationService>(
    () => ({
      getDictationState: () => host.request('getDictationState', {}),
      listDictationModels: () => host.request('listDictationModels', {}),
      installDictationModel: (modelId) => host.request('installDictationModel', { modelId }),
      removeDictationModel: (modelId) => host.request('removeDictationModel', { modelId }),
      transcribeDictation: (request) => host.request('transcribeDictation', request),
      getSettings: () => host.request('getSettings', {}),
      updateSettings: (next) => host.request('updateSettings', next),
    }),
    [host],
  )
  const [settings, setSettings] = useState<DictationSettings>({
    modelId: null,
    maxDurationSeconds: 180,
    showButton: true,
  })
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    const refresh = () =>
      void service
        .getSettings()
        .then((next) => {
          if (!controller.signal.aborted) setSettings(next)
        })
        .catch((failure) => {
          if (!controller.signal.aborted) setError(String(failure))
        })
    refresh()
    const unsubscribe = host.subscribe(refresh)
    return () => {
      controller.abort()
      unsubscribe()
    }
  }, [host, service])
  const value = {
    host,
    service,
    settings,
    async save(next: DictationSettings) {
      setSettings(await service.updateSettings(next))
    },
  }
  return { ...value, error }
}
