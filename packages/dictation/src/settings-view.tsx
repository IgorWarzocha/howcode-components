import { ActivitySpinner } from '@howaboua/howcode-sdk/common/activity-spinner'
import { composerTextActionButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { Checkbox, Select } from '@howaboua/howcode-sdk/ui/controls'
import { InlineSelect } from '@howaboua/howcode-sdk/ui/inline-select'
import type {
  DictationModelId,
  DictationModelSummary,
} from '@howaboua/pi-durable-dictation/contracts'
import { Download, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useDictation } from './context.js'
import { DICTATION_MAX_DURATION_OPTIONS } from './settings.js'

function requireModelOperation(result: { ok: boolean; error: string | null }, fallback: string) {
  if (!result.ok) throw new Error(result.error ?? fallback)
}

export function Settings({
  host: rendererHost,
}: {
  host: import('@howaboua/howcode-sdk/plugins').PluginRendererHost
}) {
  const { host, settings, service, save, error: settingsError } = useDictation(rendererHost)
  const [models, setModels] = useState<DictationModelSummary[]>([])
  const [draft, setDraft] = useState<DictationModelId | null>(null)
  const [pending, setPending] = useState(false)
  const [open, setOpen] = useState(false)
  const busy = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const refresh = useCallback(async () => setModels(await service.listDictationModels()), [service])
  useEffect(() => {
    void refresh().catch((failure) => setError(String(failure)))
    return host.subscribe(() => {
      void refresh().catch((failure) => setError(String(failure)))
    })
  }, [host, refresh])
  const selected = draft ?? settings.modelId ?? models[0]?.id ?? null
  const model = models.find((item) => item.id === selected)
  const run = async (operation: () => Promise<unknown>) => {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError(null)
    try {
      await operation()
      await refresh()
    } catch (failure) {
      setError(String(failure))
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  const visibleError = error ?? settingsError
  return (
    <div className="grid gap-4">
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
          {model && !model.installed ? (
            <button
              type="button"
              className={`${composerTextActionButtonClass} h-8 justify-center`}
              disabled={pending}
              onClick={() =>
                void run(async () => {
                  const result = await service.installDictationModel(model.id)
                  requireModelOperation(result, 'Could not download dictation model.')
                  await save({ ...settings, modelId: model.id })
                })
              }
            >
              {pending ? (
                <ActivitySpinner className="h-3 w-3 text-current" />
              ) : (
                <Download size={12} />
              )}
              <span>{pending ? 'Downloading…' : 'Download'}</span>
            </button>
          ) : (
            <button
              type="button"
              className={`${composerTextActionButtonClass} h-8 justify-center`}
              disabled={pending || !model?.managed}
              onClick={() =>
                model &&
                void run(async () => {
                  const result = await service.removeDictationModel(model.id)
                  requireModelOperation(result, 'Could not remove dictation model.')
                  if (settings.modelId === model.id) await save({ ...settings, modelId: null })
                })
              }
            >
              {pending ? (
                <ActivitySpinner className="h-3 w-3 text-current" />
              ) : (
                <Trash2 size={12} />
              )}
              <span>{pending ? 'Removing…' : 'Remove'}</span>
            </button>
          )}
        </div>
      </div>
      {visibleError ? <output role="alert">{visibleError}</output> : null}
      <div className="flex items-center justify-between gap-4">
        <span>Max dictation length</span>
        <Select
          aria-label="Max dictation length"
          value={String(settings.maxDurationSeconds)}
          disabled={pending}
          onChange={(event) =>
            void run(() => save({ ...settings, maxDurationSeconds: Number(event.target.value) }))
          }
        >
          {DICTATION_MAX_DURATION_OPTIONS.map((seconds) => (
            <option key={seconds} value={seconds}>
              {seconds / 60} minutes
            </option>
          ))}
        </Select>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span>Toggle dictation</span>
        <Checkbox
          aria-label="Toggle dictation"
          checked={settings.showButton}
          onChange={() => void run(() => save({ ...settings, showButton: !settings.showButton }))}
        />
      </div>
    </div>
  )
}
