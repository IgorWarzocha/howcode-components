import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button, Select } from '@howaboua/howcode-sdk/ui/controls'
import { useEffect, useId, useRef, useState } from 'react'
import {
  decodeSettingsState,
  type NotebookSettings,
  type NotebookSettingsState,
} from './contracts.js'

export function Settings({ host }: { host: PluginRendererHost }) {
  const journalsId = useId()
  const checkpointsId = useId()
  const [state, setState] = useState<NotebookSettingsState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  useEffect(() => {
    let disposed = false
    void host.request('getSettings', {}).then(
      (value) => {
        if (!disposed) {
          try {
            setState(decodeSettingsState(value))
          } catch (failure) {
            setError(getErrorMessage(failure, 'Could not load Notebook settings.'))
          }
        }
      },
      (failure) => {
        if (!disposed) setError(getErrorMessage(failure, 'Could not load Notebook settings.'))
      },
    )
    return () => {
      disposed = true
    }
  }, [host])
  const run = async (method: string, payload: unknown = {}) => {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError(null)
    try {
      setState(decodeSettingsState(await host.request(method, payload)))
    } catch (failure) {
      setError(getErrorMessage(failure, 'Could not update Notebook settings.'))
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  const save = (settings: NotebookSettings) => void run('updateSettings', settings)
  const visibleError = error ?? state?.maintenanceError
  return (
    <div className="grid gap-4" aria-busy={pending}>
      {state ? (
        <>
          <label htmlFor={journalsId} className="flex items-center justify-between gap-4">
            <span>Journal retention</span>
            <Select
              id={journalsId}
              value={state.settings.journals}
              disabled={pending}
              onChange={(event) => {
                const journals = event.target.value
                if (journals === 'off' || journals === 'week' || journals === 'on')
                  save({ ...state.settings, journals })
              }}
            >
              <option value="off">Off — delete existing journals</option>
              <option value="week">One week</option>
              <option value="on">Keep all</option>
            </Select>
          </label>
          <label htmlFor={checkpointsId} className="flex items-center justify-between gap-4">
            <span>Stale session checkpoint cleanup</span>
            <Select
              id={checkpointsId}
              value={state.settings.checkpointCleanup}
              disabled={pending}
              onChange={(event) => {
                const checkpointCleanup = event.target.value
                if (
                  checkpointCleanup === 'never' ||
                  checkpointCleanup === 'month' ||
                  checkpointCleanup === 'week'
                )
                  save({ ...state.settings, checkpointCleanup })
              }}
            >
              <option value="never">Never</option>
              <option value="month">After one month</option>
              <option value="week">After one week</option>
            </Select>
          </label>
          <p>
            Cleanup affects Notebook recovery checkpoints, not chats or project-pinned state.
            Turning journals off deletes existing journals.
          </p>
          {state.available ? null : (
            <p>Notebook is unavailable. Preferences are saved, but cleanup has not run.</p>
          )}
        </>
      ) : error ? null : (
        <p>Loading Notebook settings…</p>
      )}
      {visibleError ? (
        <>
          <output role="alert">
            {state?.maintenanceError && !error
              ? `Preferences saved. Cleanup failed: ${visibleError}`
              : visibleError}
          </output>
          <Button
            disabled={pending}
            onClick={() => void run(state ? 'retryMaintenance' : 'getSettings')}
          >
            Retry
          </Button>
        </>
      ) : null}
      {pending ? <output aria-live="polite">Saving and applying storage policy…</output> : null}
    </div>
  )
}
