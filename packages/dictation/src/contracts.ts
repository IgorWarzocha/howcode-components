import type {
  DictationModelId,
  DictationModelInstallResult,
  DictationModelRemoveResult,
  DictationModelSummary,
  DictationState,
} from '@howaboua/pi-durable-dictation/contracts'

export const DICTATION_ENGINES = ['local', 'codex', 'grok'] as const
export type DictationEngine = (typeof DICTATION_ENGINES)[number]
export type DictationAvailability = {
  available: boolean
  reason: string | null
  error: string | null
}
export type DictationTranscriptionRequest = {
  requestId: string
  preferredEngine: DictationEngine
  grokAccess: 'api_key' | 'oauth'
  modelId: DictationModelId | null
  maxDurationSeconds: number
  audioBase64: string
  sampleRate: number
  language?: string | null
}
export type DictationSettings = {
  preferredEngine: DictationEngine
  grokAccess: 'api_key' | 'oauth'
  modelId: DictationModelId | null
  maxDurationSeconds: number
  showButton: boolean
}
export type DictationService = {
  getDictationState: () => Promise<DictationState>
  getEngineAvailability: () => Promise<DictationAvailability>
  cancelTranscription: (requestId: string) => Promise<void>
  listDictationModels: () => Promise<DictationModelSummary[]>
  installDictationModel: (modelId: DictationModelId) => Promise<DictationModelInstallResult>
  removeDictationModel: (modelId: DictationModelId) => Promise<DictationModelRemoveResult>
  transcribeDictation: (
    request: DictationTranscriptionRequest,
    signal: AbortSignal,
  ) => Promise<{ ok: boolean; text: string; error: string | null }>
  getSettings: () => Promise<DictationSettings>
  updateSettings: (settings: DictationSettings) => Promise<DictationSettings>
}
