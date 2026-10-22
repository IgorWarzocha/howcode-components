import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { createServiceWork } from '@howaboua/howcode-sdk/node/service-work'
import type { PluginServiceContribution, PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import { createDictationService } from '@howaboua/pi-durable-dictation'
import * as Schema from 'effect/Schema'
import { createBufferedRequests } from './buffered-requests.js'
import { cloudReadiness, transcribeCloud } from './cloud-transcription.js'
import {
  DICTATION_ENGINES,
  type DictationAvailability,
  type DictationSettings,
} from './contracts.js'
import { getLocalRuntimeOptions } from './local-runtime-options.js'

const SettingsSchema = Schema.Struct({
  preferredEngine: Schema.optional(Schema.Literals(DICTATION_ENGINES)),
  grokAccess: Schema.optional(Schema.Literals(['api_key', 'oauth'])),
  modelId: Schema.NullOr(Schema.Literals(['tiny.en', 'base.en', 'small.en'])),
  maxDurationSeconds: Schema.Literals([60, 180, 300, 600]),
  showButton: Schema.Boolean,
})
const ModelSchema = Schema.Struct({ modelId: Schema.Literals(['tiny.en', 'base.en', 'small.en']) })
const decodeSettings = (value: unknown): DictationSettings => {
  const decoded = Schema.decodeUnknownSync(SettingsSchema)(value)
  return {
    ...decoded,
    preferredEngine: decoded.preferredEngine ?? 'local',
    grokAccess: decoded.grokAccess ?? 'api_key',
  }
}
function create(host: PluginServiceHost) {
  if (!host.agent) throw new Error('Dictation requires a data directory.')
  const directory = path.join(host.agent.dataDirectory, 'components', 'dictation')
  const settingsPath = path.join(directory, 'settings.json')
  const persist = (value: DictationSettings) => {
    writeFileSync(`${settingsPath}.partial`, JSON.stringify(value))
    renameSync(`${settingsPath}.partial`, settingsPath)
  }
  let settings: DictationSettings
  try {
    settings = decodeSettings(JSON.parse(readFileSync(settingsPath, 'utf8')))
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
    settings = decodeSettings(
      host.dictation?.initialSettings() ?? {
        modelId: null,
        maxDurationSeconds: 180,
        showButton: true,
      },
    )
    mkdirSync(directory, { recursive: true })
    persist(settings)
  }
  const work = createServiceWork('Dictation settings')
  const uploads = createBufferedRequests()
  const pending = new Map<string, AbortController>()
  const abortPending = () => {
    uploads.abortAll()
    for (const controller of pending.values()) controller.abort()
  }
  const requireModels = async (signal: AbortSignal) => {
    if (!host.models) throw new Error('Authenticated models are unavailable in this host.')
    const models = await host.models()
    signal.throwIfAborted()
    return models
  }
  let active = 0
  let stopping = false
  const run = <A>(operation: () => Promise<A>) =>
    work.run(async () => {
      if (stopping) throw new Error('Dictation service is shutting down.')
      active += 1
      try {
        return await operation()
      } finally {
        active -= 1
      }
    })
  const component = createDictationService({
    ...getLocalRuntimeOptions(),
    modelDirectory: path.join(host.agent.dataDirectory, 'models', 'whisper'),
    getSelectedModelId: () => settings.modelId,
    onDownloadLog: (event) => host.publishEvent(event),
  })
  return {
    isBusy: () => active > 0,
    requests: {
      getSettings: () => run(async () => settings),
      updateSettings: (payload: unknown) =>
        run(async () => {
          const next = decodeSettings(payload)
          persist(next)
          if (
            next.preferredEngine !== settings.preferredEngine ||
            next.grokAccess !== settings.grokAccess ||
            next.modelId !== settings.modelId ||
            next.maxDurationSeconds !== settings.maxDurationSeconds
          )
            abortPending()
          settings = next
          host.publishEvent({ type: 'dictation-settings-changed' })
          return settings
        }),
      getDictationState: () => run(() => component.service.getDictationState()),
      getEngineAvailability: () =>
        run(async (): Promise<DictationAvailability> => {
          const engine = settings.preferredEngine
          const access = settings.grokAccess
          if (engine === 'local') return component.service.getDictationState()
          const id = crypto.randomUUID()
          const controller = new AbortController()
          pending.set(id, controller)
          try {
            return await cloudReadiness(
              engine,
              await requireModels(controller.signal),
              controller.signal,
              access,
            )
          } catch (error) {
            return {
              available: false,
              reason: 'authentication-required',
              error: error instanceof Error ? error.message : String(error),
            }
          } finally {
            pending.delete(id)
          }
        }),
      cancelTranscription: (payload: unknown) =>
        run(async () => {
          uploads.cancel(payload)
        }),
      listDictationModels: () => run(() => component.service.listDictationModels()),
      installDictationModel: (payload: unknown) =>
        run(() =>
          component.service.installDictationModel(Schema.decodeUnknownSync(ModelSchema)(payload)),
        ),
      removeDictationModel: (payload: unknown) =>
        run(() =>
          component.service.removeDictationModel(Schema.decodeUnknownSync(ModelSchema)(payload)),
        ),
      beginTranscription: (payload: unknown) =>
        run(async () => {
          const metadata = uploads.begin(payload)
          if (
            metadata.preferredEngine !== settings.preferredEngine ||
            metadata.modelId !== settings.modelId ||
            metadata.grokAccess !== settings.grokAccess ||
            metadata.maxDurationSeconds !== settings.maxDurationSeconds
          ) {
            uploads.complete(metadata.requestId)
            throw new Error('Dictation settings changed. Please record again.')
          }
        }),
      uploadTranscription: (payload: unknown) => run(async () => uploads.append(payload)),
      transcribeDictation: (payload: unknown) =>
        run(async () => {
          const request = uploads.take(payload)
          try {
            request.signal.throwIfAborted()
            if (request.preferredEngine === 'local')
              return await component.service.transcribeDictation({
                ...request,
                audioBase64: request.audio.toString('base64'),
              })
            const text = await transcribeCloud({
              ...request,
              engine: request.preferredEngine,
              models: await requireModels(request.signal),
            })
            request.signal.throwIfAborted()
            return { ok: true, text, error: null }
          } catch (error) {
            return {
              ok: false,
              text: '',
              error: request.signal.aborted
                ? 'Dictation cancelled.'
                : getErrorMessage(error, 'Could not transcribe dictation.'),
            }
          } finally {
            uploads.complete(request.requestId)
          }
        }),
    },
    async dispose() {
      stopping = true
      abortPending()
      const drain = work.stop()
      await component.dispose()
      await drain
    },
  }
}
export default { create } satisfies PluginServiceContribution
