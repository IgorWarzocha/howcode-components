import { ActivitySpinner } from '@howaboua/howcode-sdk/common/activity-spinner'
import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { composerTextActionButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { InlineSelect } from '@howaboua/howcode-sdk/ui/inline-select'
import type {
  DictationModelId,
  DictationModelSummary,
} from '@howaboua/pi-durable-dictation/contracts'
import { Download, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { DictationService, DictationSettings } from './contracts.js'

export function LocalModelSettings({
  host,
  settings,
  service,
  save,
  pending,
  run,
  onError,
}: {
  host: PluginRendererHost
  settings: DictationSettings
  service: DictationService
  save: (settings: DictationSettings) => Promise<void>
  pending: boolean
  run: (operation: () => Promise<unknown>) => Promise<void>
  onError: (error: string) => void
}) {
  const [models, setModels] = useState<DictationModelSummary[]>([])
  const [draft, setDraft] = useState<DictationModelId | null>(null)
  const [open, setOpen] = useState(false)
  const refresh = useCallback(async () => setModels(await service.listDictationModels()), [service])
  useEffect(() => {
    let disposed = false
    const update = () =>
      void service
        .listDictationModels()
        .then((next) => {
          if (!disposed) setModels(next)
        })
        .catch((error) => {
          if (!disposed) onError(String(error))
        })
    update()
    const unsubscribe = host.subscribe(update)
    return () => {
      disposed = true
      unsubscribe()
    }
  }, [host, service, onError])
  const selected = draft ?? settings.modelId ?? models[0]?.id ?? null
  const model = models.find((item) => item.id === selected)
  const installed = model?.installed ?? false
  const changeInstallation = () => {
    if (!model) return
    void run(async () => {
      const result = installed
        ? await service.removeDictationModel(model.id)
        : await service.installDictationModel(model.id)
      if (!result.ok) throw new Error(result.error ?? 'Could not update dictation model.')
      if (!installed) await save({ ...settings, modelId: model.id })
      else if (settings.modelId === model.id) await save({ ...settings, modelId: null })
      await refresh()
    })
  }
  return (
    <div className="flex items-center justify-between gap-4">
      <span>Speech-to-text model</span>
      <div className="flex items-center justify-end gap-2">
        <InlineSelect
          id="dictation-model"
          disabled={pending}
          className="min-w-0"
          value={selected ?? ''}
          open={open}
          onOpenChange={setOpen}
          options={models.map((item) => ({
            value: item.id,
            label: `${item.name} · ${item.downloadSizeLabel}`,
          }))}
          onChange={(id) => {
            const next = models.find((item) => item.id === id)
            if (!next) return
            setDraft(next.id)
            if (next.installed) void run(() => save({ ...settings, modelId: next.id }))
          }}
        />
        <button
          type="button"
          className={`${composerTextActionButtonClass} h-8 justify-center`}
          disabled={pending || !model || (installed && !model.managed)}
          onClick={changeInstallation}
        >
          {pending ? (
            <ActivitySpinner className="h-3 w-3 text-current" />
          ) : installed ? (
            <Trash2 size={12} />
          ) : (
            <Download size={12} />
          )}
          <span>{pending ? 'Updating…' : installed ? 'Remove' : 'Download'}</span>
        </button>
      </div>
    </div>
  )
}
