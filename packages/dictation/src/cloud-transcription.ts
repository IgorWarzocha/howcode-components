import type { Models } from '@earendil-works/pi-ai'
import {
  checkGippityDictationReadiness,
  transcribeGippityDictation,
} from '@howaboua/pi-durable-gippity-voice'
import {
  checkGrokDictationReadiness,
  transcribeGrokDictation,
} from '@howaboua/pi-durable-grok-voice'
import type { DictationAvailability, DictationEngine } from './contracts.js'

export async function cloudReadiness(
  engine: Exclude<DictationEngine, 'local'>,
  models: Models,
  signal: AbortSignal,
  access: 'api_key' | 'oauth',
): Promise<DictationAvailability> {
  const result = await (engine === 'codex'
    ? checkGippityDictationReadiness({ models, signal })
    : checkGrokDictationReadiness({ models, signal, access }))
  return {
    available: result.ready,
    reason: result.ready ? null : 'authentication-required',
    error: result.ready ? null : result.reason,
  }
}

export async function transcribeCloud(input: {
  engine: Exclude<DictationEngine, 'local'>
  models: Models
  audio: Uint8Array
  sampleRate: 16000
  language?: string | null | undefined
  signal: AbortSignal
  grokAccess: 'api_key' | 'oauth'
}) {
  if (input.audio.length < 3_200 || input.audio.length > 19_200_000) {
    throw new Error('Cloud dictation requires between 0.1 seconds and 10 minutes of audio.')
  }
  const request = {
    models: input.models,
    audio: input.audio,
    sampleRate: input.sampleRate,
    ...(input.language ? { language: input.language } : {}),
    signal: input.signal,
  }
  return input.engine === 'codex'
    ? transcribeGippityDictation(request)
    : transcribeGrokDictation({ ...request, access: input.grokAccess })
}
