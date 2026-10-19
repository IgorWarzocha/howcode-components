import { Checkbox, Select } from '@howaboua/howcode-sdk/ui/controls'
import { useEffect, useRef, useState } from 'react'
import { useDictation } from './context.js'
import { DICTATION_ENGINES, type DictationAvailability } from './contracts.js'
import { LocalModelSettings } from './local-model-settings.js'
import { DICTATION_MAX_DURATION_OPTIONS } from './settings.js'

export function Settings({
  host: rendererHost,
}: {
  host: import('@howaboua/howcode-sdk/plugins').PluginRendererHost
}) {
  const { host, settings, service, save, error: settingsError } = useDictation(rendererHost)
  const [availability, setAvailability] = useState<DictationAvailability | null>(null)
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let disposed = false
    setAvailability(null)
    if (settings.preferredEngine === 'local') return
    void settings.grokAccess
    const refreshReadiness = () =>
      void service
        .getEngineAvailability()
        .then((next) => {
          if (!disposed) setAvailability(next)
        })
        .catch((failure) => {
          if (!disposed) setError(String(failure))
        })
    refreshReadiness()
    const unsubscribe = host.subscribe(refreshReadiness)
    return () => {
      disposed = true
      unsubscribe()
    }
  }, [host, service, settings.preferredEngine, settings.grokAccess])
  const run = async (operation: () => Promise<unknown>) => {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError(null)
    try {
      await operation()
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
        <span>Preferred dictation engine</span>
        <Select
          aria-label="Preferred dictation engine"
          value={settings.preferredEngine}
          disabled={pending}
          onChange={(event) => {
            const preferredEngine = DICTATION_ENGINES.find(
              (engine) => engine === event.target.value,
            )
            if (preferredEngine) void run(() => save({ ...settings, preferredEngine }))
          }}
        >
          <option value="local">Local Whisper</option>
          <option value="codex">OpenAI Codex</option>
          <option value="grok">Grok</option>
        </Select>
      </div>
      {settings.preferredEngine === 'grok' ? (
        <div className="flex items-center justify-between gap-4">
          <span>Grok authentication</span>
          <Select
            aria-label="Grok authentication"
            value={settings.grokAccess}
            disabled={pending}
            onChange={(event) => {
              const grokAccess = event.target.value === 'oauth' ? 'oauth' : 'api_key'
              void run(() => save({ ...settings, grokAccess }))
            }}
          >
            <option value="api_key">API key</option>
            <option value="oauth">OAuth</option>
          </Select>
        </div>
      ) : null}
      {settings.preferredEngine === 'local' ? (
        <LocalModelSettings
          host={host}
          settings={settings}
          service={service}
          save={save}
          pending={pending}
          run={run}
          onError={setError}
        />
      ) : (
        <output aria-live="polite">
          {availability
            ? availability.available
              ? 'Credentials available. Provider access is checked when you dictate.'
              : (availability.error ?? 'Sign in to the selected provider in Models.')
            : 'Checking authentication…'}
        </output>
      )}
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
      {settings.preferredEngine === 'local' ? null : (
        <p>
          Audio is sent to the selected cloud engine only when you dictate. Provider usage may incur
          charges. Authentication comes from Models. No automatic fallback.
        </p>
      )}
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
