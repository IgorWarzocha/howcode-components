import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useEffect, useMemo, useState } from 'react'
import type { DictationService, DictationSettings } from './contracts.js'

export function useDictation(host: PluginRendererHost) {
  const service = useMemo<DictationService>(
    () => ({
      getDictationState: () => host.request('getDictationState', {}),
      getEngineAvailability: () => host.request('getEngineAvailability', {}),
      cancelTranscription: (requestId) => host.request('cancelTranscription', { requestId }),
      listDictationModels: () => host.request('listDictationModels', {}),
      installDictationModel: (modelId) => host.request('installDictationModel', { modelId }),
      removeDictationModel: (modelId) => host.request('removeDictationModel', { modelId }),
      transcribeDictation: async (request, signal) => {
        const { audioBase64, ...metadata } = request
        let completed = false
        try {
          signal.throwIfAborted()
          await host.request('beginTranscription', metadata)
          signal.throwIfAborted()
          // 192 KiB decoded chunks stay well below the host's ordinary JSON body limit.
          const chunkCharacters = 262_144
          for (
            let offset = 0, index = 0;
            offset < audioBase64.length;
            offset += chunkCharacters, index += 1
          ) {
            await host.request('uploadTranscription', {
              requestId: request.requestId,
              index,
              audioBase64: audioBase64.slice(offset, offset + chunkCharacters),
            })
            signal.throwIfAborted()
          }
          const result = await host.request<
            Awaited<ReturnType<DictationService['transcribeDictation']>>
          >('transcribeDictation', { requestId: request.requestId })
          signal.throwIfAborted()
          completed = true
          return result
        } finally {
          // Also cancel after a delayed begin acknowledgement, not just at the first abort.
          if (!completed)
            await host.request('cancelTranscription', { requestId: request.requestId })
        }
      },
      getSettings: () => host.request('getSettings', {}),
      updateSettings: (next) => host.request('updateSettings', next),
    }),
    [host],
  )
  const [settings, setSettings] = useState<DictationSettings>({
    preferredEngine: 'local',
    grokAccess: 'api_key',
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
