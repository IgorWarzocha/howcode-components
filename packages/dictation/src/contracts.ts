import type {
  DictationModelId,
  DictationModelInstallResult,
  DictationModelRemoveResult,
  DictationModelSummary,
  DictationState,
  DictationTranscriptionRequest,
  DictationTranscriptionResult,
} from '@howaboua/pi-durable-dictation/contracts'

export type DictationSettings = {
  modelId: DictationModelId | null
  maxDurationSeconds: number
  showButton: boolean
}
export type DictationService = {
  getDictationState: () => Promise<DictationState>
  listDictationModels: () => Promise<DictationModelSummary[]>
  installDictationModel: (modelId: DictationModelId) => Promise<DictationModelInstallResult>
  removeDictationModel: (modelId: DictationModelId) => Promise<DictationModelRemoveResult>
  transcribeDictation: (
    request: DictationTranscriptionRequest,
  ) => Promise<DictationTranscriptionResult>
  getSettings: () => Promise<DictationSettings>
  updateSettings: (settings: DictationSettings) => Promise<DictationSettings>
}
