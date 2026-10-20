import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button, Field, Input } from '@howaboua/howcode-sdk/ui/controls'
import { useId, useState } from 'react'
import { type InitiativeView, positive } from './contracts.js'
import { type Perform, resolvedDate, useInitiative } from './renderer-state.js'
import { DurationForm, ScopeControls } from './scope-controls.js'
import { type TimingPreferences, validateTimingPreferences } from './timing.js'

const hourMs = 60 * 60_000

function TimingForm({
  timing,
  busy,
  perform,
}: {
  timing: TimingPreferences
  busy: boolean
  perform: Perform
}) {
  const id = useId()
  const [draft, setDraft] = useState({
    lowMs: String(timing.lowMs / hourMs),
    normalMs: String(timing.normalMs / hourMs),
    highMs: String(timing.highMs / hourMs),
    promptQuietMs: String(timing.promptQuietMs / 60_000),
  })
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const fields = [
    { key: 'lowMs', label: 'Low · hours' },
    { key: 'normalMs', label: 'Normal · hours' },
    { key: 'highMs', label: 'High · hours' },
    { key: 'promptQuietMs', label: 'Quiet period · minutes' },
  ] as const
  return (
    <form
      className="initiative-timing"
      onSubmit={(event) => {
        event.preventDefault()
        setError('')
        setSaved(false)
        try {
          const next = validateTimingPreferences({
            ...timing,
            lowMs: positive(Number(draft.lowMs), 'Low gap') * hourMs,
            normalMs: positive(Number(draft.normalMs), 'Normal gap') * hourMs,
            highMs: positive(Number(draft.highMs), 'High gap') * hourMs,
            promptQuietMs: positive(Number(draft.promptQuietMs), 'quiet period') * 60_000,
          })
          void perform('settings', { timing: next }).then(setSaved)
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : String(failure))
        }
      }}
    >
      <div className="initiative-timing-fields">
        {fields.map(({ key, label }) => (
          <Field key={key} htmlFor={`${id}-${key}`}>
            {label}
            <Input
              id={`${id}-${key}`}
              type="number"
              min="0"
              step="any"
              required
              value={draft[key]}
              disabled={busy}
              aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setDraft({ ...draft, [key]: event.target.value })
                setSaved(false)
              }}
            />
          </Field>
        ))}
      </div>
      <p id={`${id}-hint`} className="initiative-hint">
        Minimum gaps, not required wake-ups. Use positive values with Low ≥ Normal ≥ High. User
        activity across the app can postpone check-ins. The quiet period starts after each user
        prompt.
      </p>
      {error && (
        <p id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
      <div className="initiative-controls">
        <Button type="submit" disabled={busy}>
          Save timing
        </Button>
        {saved && <span role="status">Timing saved.</span>}
      </div>
    </form>
  )
}

function AppControls({
  view,
  busy,
  perform,
}: {
  view: InitiativeView
  busy: boolean
  perform: Perform
}) {
  const [confirmHalt, setConfirmHalt] = useState(false)
  return (
    <section className="initiative-app">
      <h3>App-wide pause</h3>
      <p>
        Timed snooze expires automatically. It does not clear an indefinite halt or change
        individual snooze deadlines.
      </p>
      {view.appSnoozedUntil !== null && view.appSnoozedUntil > Date.now() && (
        <div className="initiative-status">
          <p>App snoozed until {resolvedDate(view.appSnoozedUntil, view.timezone)}.</p>
          <Button
            disabled={busy}
            onClick={() => {
              void perform('clearAppSnooze', {})
            }}
          >
            Clear app snooze
          </Button>
        </div>
      )}
      <DurationForm busy={busy} onSnooze={(duration) => perform('appSnooze', duration)} />
      {confirmHalt ? (
        <div className="initiative-halt">
          <p>
            Halt proactive work everywhere? Each scope, including the main assistant, must be
            resumed individually. New workspaces start paused. Accepted work can finish.
          </p>
          <div className="initiative-controls">
            <Button
              disabled={busy}
              onClick={() => {
                void perform('halt', {}).then((ok) => {
                  if (ok) setConfirmHalt(false)
                })
              }}
            >
              Confirm halt
            </Button>
            <Button disabled={busy} onClick={() => setConfirmHalt(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button disabled={busy} onClick={() => setConfirmHalt(true)}>
          Halt all proactive work…
        </Button>
      )}
    </section>
  )
}

export function Settings({ host }: { host: PluginRendererHost }) {
  const { view, busy, error, perform, retry } = useInitiative(host)
  return (
    <div className="initiative-settings">
      <h2>Initiative</h2>
      {error && <p role="alert">{error}</p>}
      {view ? (
        <>
          <section>
            <h3>Adaptive timing</h3>
            <TimingForm timing={view.timing} busy={busy} perform={perform} />
          </section>
          <AppControls view={view} busy={busy} perform={perform} />
          <section>
            <h3>Scopes</h3>
            {view.scopes.length === 0 && <p>No workspaces yet.</p>}
            {view.scopes.map((scope) => (
              <ScopeControls
                key={scope.workspaceId}
                scope={scope}
                view={view}
                busy={busy}
                perform={perform}
              />
            ))}
          </section>
        </>
      ) : (
        <>
          <p role="status">
            {error ? 'Initiative settings are unavailable.' : 'Loading initiative…'}
          </p>
          <Button onClick={retry}>Reload</Button>
        </>
      )}
    </div>
  )
}
