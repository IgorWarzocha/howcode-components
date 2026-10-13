import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createServiceWork } from '@howaboua/howcode-sdk/node/service-work'
import type { PluginServiceContribution, PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import { createDictationService } from '@howaboua/pi-durable-dictation'
import * as Schema from 'effect/Schema'
import type { DictationSettings } from './contracts.js'

const SettingsSchema = Schema.Struct({
  modelId: Schema.NullOr(Schema.Literals(['tiny.en', 'base.en', 'small.en'])),
  maxDurationSeconds: Schema.Literals([60, 180, 300, 600]),
  showButton: Schema.Boolean,
})
const ModelSchema = Schema.Struct({ modelId: Schema.Literals(['tiny.en', 'base.en', 'small.en']) })
const AudioSchema = Schema.Struct({
  audioBase64: Schema.String,
  sampleRate: Schema.Number,
  language: Schema.optional(Schema.NullOr(Schema.String)),
})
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
    settings = Schema.decodeUnknownSync(SettingsSchema)(
      JSON.parse(readFileSync(settingsPath, 'utf8')),
    )
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
    settings = Schema.decodeUnknownSync(SettingsSchema)(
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
  let active = 0
  const run = <A>(operation: () => Promise<A>) =>
    work.run(async () => {
      active += 1
      try {
        return await operation()
      } finally {
        active -= 1
      }
    })
  const component = createDictationService({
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
          const next = Schema.decodeUnknownSync(SettingsSchema)(payload)
          persist(next)
          settings = next
          host.publishEvent({ type: 'dictation-settings-changed' })
          return settings
        }),
      getDictationState: () => run(() => component.service.getDictationState()),
      listDictationModels: () => run(() => component.service.listDictationModels()),
      installDictationModel: (payload: unknown) =>
        run(() =>
          component.service.installDictationModel(Schema.decodeUnknownSync(ModelSchema)(payload)),
        ),
      removeDictationModel: (payload: unknown) =>
        run(() =>
          component.service.removeDictationModel(Schema.decodeUnknownSync(ModelSchema)(payload)),
        ),
      transcribeDictation: (payload: unknown) =>
        run(() =>
          component.service.transcribeDictation(Schema.decodeUnknownSync(AudioSchema)(payload)),
        ),
    },
    async dispose() {
      const drain = work.stop()
      await component.dispose()
      await drain
    },
  }
}
export default { create } satisfies PluginServiceContribution
