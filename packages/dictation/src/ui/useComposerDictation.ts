import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { useLatestRef } from '@howaboua/howcode-sdk/hooks/useLatestRef'
import type { DictationModelId } from '@howaboua/pi-durable-dictation/contracts'
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useDictation } from '../context.js'
import type { DictationAvailability, DictationEngine, DictationService } from '../contracts.js'
import {
  appendDictatedText,
  canUseLocalDictationCapture,
  type LocalDictationCaptureSession,
  startLocalDictationCapture,
} from './local-dictation.js'

type DictationSessionIdentity = {
  scopeKey: string
  token: number
}

type DictationRefs = {
  activeScopeKeyRef: React.MutableRefObject<string>
  sessionTokenRef: React.MutableRefObject<number>
  requestIdRef: React.MutableRefObject<string | null>
  controllerRef: React.MutableRefObject<AbortController | null>
}

function isCurrentDictationSession(refs: DictationRefs, identity: DictationSessionIdentity) {
  return (
    refs.activeScopeKeyRef.current === identity.scopeKey &&
    refs.sessionTokenRef.current === identity.token
  )
}

function setDictationTranscribing(input: {
  setDictationActive: Dispatch<SetStateAction<boolean>>
  setDictationInterimText: Dispatch<SetStateAction<string>>
}) {
  input.setDictationActive(false)
  input.setDictationInterimText('Transcribing…')
}

async function transcribeCapturedAudio(input: {
  service: DictationService
  capture: LocalDictationCaptureSession
  preferredEngine: DictationEngine
  grokAccess: 'api_key' | 'oauth'
  maxDurationSeconds: number
  modelId: DictationModelId | null
  identity: DictationSessionIdentity
  refs: DictationRefs
  setDraftValue: Dispatch<SetStateAction<string>>
  setErrorMessage: Dispatch<SetStateAction<string | null>>
}) {
  const audio = await input.capture.stop()
  if (!isCurrentDictationSession(input.refs, input.identity)) return
  if (!audio.audioBase64) {
    input.setErrorMessage('No speech was captured.')
    return
  }
  const requestId = crypto.randomUUID()
  input.refs.requestIdRef.current = requestId
  const controller = new AbortController()
  input.refs.controllerRef.current = controller
  const result = await input.service.transcribeDictation(
    {
      requestId,
      preferredEngine: input.preferredEngine,
      grokAccess: input.grokAccess,
      maxDurationSeconds: input.maxDurationSeconds,
      modelId: input.modelId,
      audioBase64: audio.audioBase64,
      sampleRate: audio.sampleRate,
      language: navigator.language || null,
    },
    controller.signal,
  )
  if (!isCurrentDictationSession(input.refs, input.identity)) return
  if (!result?.ok) {
    input.setErrorMessage(result?.error ?? 'Could not transcribe dictation.')
    return
  }
  if (result.text.trim()) {
    input.setDraftValue((current) => appendDictatedText(current, result.text))
    input.setErrorMessage(null)
  }
}

async function readDictationAvailability(
  service: DictationService,
  setErrorMessage: Dispatch<SetStateAction<string | null>>,
) {
  try {
    return await service.getEngineAvailability()
  } catch {
    setErrorMessage('Could not verify dictation availability in this runtime.')
    return 'unavailable'
  }
}

function getUnavailableDictationToggleResult(
  availability: DictationAvailability | null,
  setErrorMessage: Dispatch<SetStateAction<string | null>>,
) {
  if (!(availability && !availability.available)) return null
  if (availability.reason === 'missing-model') {
    setErrorMessage(null)
    return 'setup-required' as const
  }
  setErrorMessage(availability.error ?? 'Dictation is unavailable in this runtime.')
  return 'unavailable' as const
}

type StartDictationCaptureInput = {
  service: DictationService
  clearDictationSession: () => void
  dictationMaxDurationSeconds: number
  dictationCaptureRef: React.MutableRefObject<LocalDictationCaptureSession | null>
  dictationSessionTokenRef: React.MutableRefObject<number>
  setDictationActive: Dispatch<SetStateAction<boolean>>
  setDictationInterimText: Dispatch<SetStateAction<string>>
  setDictationState: Dispatch<SetStateAction<DictationAvailability | null>>
  setErrorMessage: Dispatch<SetStateAction<string | null>>
}

async function startDictationCapture(input: StartDictationCaptureInput) {
  if (!canUseLocalDictationCapture()) {
    input.setErrorMessage(
      globalThis.isSecureContext
        ? 'Dictation is unavailable in this browser.'
        : 'Dictation requires HTTPS or localhost for microphone access.',
    )
    return 'unavailable' as const
  }

  const requestToken = input.dictationSessionTokenRef.current
  try {
    const availability = await readDictationAvailability(input.service, input.setErrorMessage)
    if (requestToken !== input.dictationSessionTokenRef.current) return 'unavailable' as const
    if (availability === 'unavailable') return 'unavailable' as const
    if (availability) input.setDictationState(availability)
    const unavailableResult = getUnavailableDictationToggleResult(
      availability,
      input.setErrorMessage,
    )
    if (unavailableResult) return unavailableResult

    const capture = await startLocalDictationCapture(input.dictationMaxDurationSeconds)
    if (requestToken !== input.dictationSessionTokenRef.current) {
      await capture.abort()
      return 'unavailable' as const
    }
    input.dictationSessionTokenRef.current += 1
    input.dictationCaptureRef.current = capture
    input.setDictationActive(true)
    input.setDictationInterimText('')
    input.setErrorMessage(null)
    return 'started' as const
  } catch (error) {
    if (requestToken !== input.dictationSessionTokenRef.current) return 'unavailable' as const
    input.clearDictationSession()
    input.setErrorMessage(getErrorMessage(error, 'Could not start dictation.'))
    return 'unavailable' as const
  }
}

type UseComposerDictationProps = {
  host: import('@howaboua/howcode-sdk/plugins').PluginRendererHost
  activeView: string
  dictationModelId: DictationModelId | null
  preferredEngine: DictationEngine
  grokAccess: 'api_key' | 'oauth'
  dictationMaxDurationSeconds: number
  draftChatId: string | null
  directoryId: string
  conversationId: string | null
  setDraftValue: Dispatch<SetStateAction<string>>
  setErrorMessage: Dispatch<SetStateAction<string | null>>
}

export function useComposerDictation({
  host: rendererHost,
  activeView,
  dictationModelId,
  preferredEngine,
  grokAccess,
  dictationMaxDurationSeconds,
  draftChatId,
  directoryId,
  conversationId,
  setDraftValue,
  setErrorMessage,
}: UseComposerDictationProps) {
  const { host, service } = useDictation(rendererHost)
  const enabled = host.enabled
  const { getEngineAvailability: getDictationStateQuery } = service
  const requestIdRef = useRef<string | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const dictationCaptureRef = useRef<LocalDictationCaptureSession | null>(null)
  const [dictationActive, setDictationActive] = useState(false)
  const [dictationInterimText, setDictationInterimText] = useState('')
  const [dictationState, setDictationState] = useState<DictationAvailability | null>(null)
  const dictationSessionTokenRef = useRef(0)
  const dictationFlushPromiseRef = useRef<Promise<void> | null>(null)
  const dictationStartPromiseRef = useRef<Promise<
    'started' | 'setup-required' | 'unavailable'
  > | null>(null)
  const dictationScopeKey = useMemo(
    () =>
      `${activeView}::${directoryId}::${conversationId ?? ''}::${draftChatId ?? ''}::${preferredEngine}::${grokAccess}::${dictationModelId ?? ''}::${dictationMaxDurationSeconds}`,
    [
      activeView,
      draftChatId,
      directoryId,
      conversationId,
      preferredEngine,
      grokAccess,
      dictationModelId,
      dictationMaxDurationSeconds,
    ],
  )
  const activeDictationScopeKeyRef = useLatestRef(dictationScopeKey)

  const clearPendingDictationFlush = useCallback(() => {
    dictationFlushPromiseRef.current = null
  }, [])

  const clearDictationSession = useCallback(() => {
    dictationCaptureRef.current = null
    setDictationActive(false)
    setDictationInterimText('')
  }, [])

  const abortDictationSession = useCallback(() => {
    dictationSessionTokenRef.current += 1
    const requestId = requestIdRef.current
    requestIdRef.current = null
    controllerRef.current?.abort()
    controllerRef.current = null
    if (requestId)
      void service.cancelTranscription(requestId).catch((error) => {
        setErrorMessage(getErrorMessage(error, 'Could not cancel dictation.'))
      })
    clearPendingDictationFlush()

    const capture = dictationCaptureRef.current
    if (!capture) {
      clearDictationSession()
      return
    }

    void capture.abort().catch(() => undefined)
    clearDictationSession()
  }, [clearDictationSession, clearPendingDictationFlush, service, setErrorMessage])

  const stopDictationAndFlush = useCallback(async () => {
    // Submission must not race microphone acquisition already in progress.
    if (activeDictationScopeKeyRef.current !== dictationScopeKey) return
    if (dictationStartPromiseRef.current) await dictationStartPromiseRef.current
    if (activeDictationScopeKeyRef.current !== dictationScopeKey) return
    if (dictationFlushPromiseRef.current) {
      await dictationFlushPromiseRef.current
      return
    }

    const capture = dictationCaptureRef.current
    if (!capture) {
      return
    }

    dictationCaptureRef.current = null

    const identity = {
      scopeKey: activeDictationScopeKeyRef.current,
      token: dictationSessionTokenRef.current,
    }
    const refs = {
      activeScopeKeyRef: activeDictationScopeKeyRef,
      sessionTokenRef: dictationSessionTokenRef,
      requestIdRef,
      controllerRef,
    }
    const flushPromise = (async () => {
      setDictationTranscribing({ setDictationActive, setDictationInterimText })
      try {
        await transcribeCapturedAudio({
          service,
          capture,
          preferredEngine,
          grokAccess,
          maxDurationSeconds: dictationMaxDurationSeconds,
          modelId: dictationModelId,
          identity,
          refs,
          setDraftValue,
          setErrorMessage,
        })
      } catch (error) {
        if (isCurrentDictationSession(refs, identity)) {
          setErrorMessage(getErrorMessage(error, 'Could not stop dictation.'))
        }
      } finally {
        if (isCurrentDictationSession(refs, identity)) {
          requestIdRef.current = null
          controllerRef.current = null
          dictationFlushPromiseRef.current = null
          clearDictationSession()
        }
      }
    })()

    dictationFlushPromiseRef.current = flushPromise
    await flushPromise
  }, [
    activeDictationScopeKeyRef,
    dictationScopeKey,
    clearDictationSession,
    setDraftValue,
    setErrorMessage,
    service,
    preferredEngine,
    grokAccess,
    dictationMaxDurationSeconds,
    dictationModelId,
  ])

  useEffect(() => {
    void dictationScopeKey
    abortDictationSession()
  }, [abortDictationSession, dictationScopeKey])

  useEffect(() => {
    if (!enabled) abortDictationSession()
    return abortDictationSession
  }, [abortDictationSession, enabled])

  useEffect(() => {
    let disposed = false

    void dictationModelId
    void preferredEngine
    void grokAccess

    if (!enabled) {
      return
    }

    void getDictationStateQuery()
      .then((state) => {
        if (!disposed) {
          setDictationState(state)
        }
      })
      .catch(() => {
        if (!disposed) {
          setDictationState(null)
        }
      })

    return () => {
      disposed = true
    }
  }, [dictationModelId, preferredEngine, grokAccess, enabled, getDictationStateQuery])

  const dictationMissingModel =
    preferredEngine === 'local' && dictationState?.reason === 'missing-model'
  const dictationSupported = useMemo(
    () => canUseLocalDictationCapture() && (dictationState?.available ?? true),
    [dictationState],
  )

  const toggleDictation = async () => {
    if (!enabled) return 'unavailable' as const

    if (dictationCaptureRef.current) {
      void stopDictationAndFlush()
      return 'stopped' as const
    }

    if (dictationStartPromiseRef.current) {
      return await dictationStartPromiseRef.current
    }

    if (dictationFlushPromiseRef.current) {
      await dictationFlushPromiseRef.current
      return 'stopped' as const
    }

    const startPromise = startDictationCapture({
      service,
      clearDictationSession,
      dictationMaxDurationSeconds,
      dictationCaptureRef,
      dictationSessionTokenRef,
      setDictationActive,
      setDictationInterimText,
      setDictationState,
      setErrorMessage,
    })
    dictationStartPromiseRef.current = startPromise
    try {
      return await startPromise
    } finally {
      if (dictationStartPromiseRef.current === startPromise) {
        dictationStartPromiseRef.current = null
      }
    }
  }

  const cancelDictation = useCallback(async () => {
    if (dictationStartPromiseRef.current) {
      abortDictationSession()
      await dictationStartPromiseRef.current
      return
    }
    if (dictationCaptureRef.current) {
      abortDictationSession()
      return
    }

    if (dictationFlushPromiseRef.current) {
      const pendingFlush = dictationFlushPromiseRef.current
      abortDictationSession()
      await pendingFlush.catch(() => undefined)
    }
  }, [abortDictationSession])

  return {
    cancelDictation,
    dictationActive,
    dictationInterimText,
    dictationMissingModel,
    dictationSupported,
    stopDictationAndFlush,
    toggleDictation,
    hasDictationSession: () =>
      Boolean(
        dictationCaptureRef.current ||
          dictationStartPromiseRef.current ||
          dictationFlushPromiseRef.current,
      ),
  }
}
