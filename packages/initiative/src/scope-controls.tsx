import { Button, Field, Input, Select } from '@howaboua/howcode-sdk/ui/controls'
import { useId, useState } from 'react'
import type { InitiativeView, ScopeView } from './contracts.js'
import { decodeLevel, type Perform, resolvedDate } from './renderer-state.js'

const levels = ['off', 'low', 'normal', 'high'] as const

export function DurationForm({
  busy,
  onSnooze,
}: {
  busy: boolean
  onSnooze: (duration: { durationHours: number } | { durationDays: number }) => Promise<boolean>
}) {
  const id = useId()
  const [amount, setAmount] = useState('2')
  const [unit, setUnit] = useState('hours')
  return (
    <form
      className="initiative-duration"
      onSubmit={(event) => {
        event.preventDefault()
        const duration = Number(amount)
        if (!Number.isFinite(duration) || duration <= 0) return
        void onSnooze(unit === 'days' ? { durationDays: duration } : { durationHours: duration })
      }}
    >
      <Field htmlFor={`${id}-amount`}>
        Snooze for
        <Input
          id={`${id}-amount`}
          type="number"
          min={Number.MIN_VALUE}
          step="any"
          required
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          disabled={busy}
        />
      </Field>
      <Field htmlFor={`${id}-unit`}>
        <span className="initiative-sr-only">Duration unit</span>
        <Select
          id={`${id}-unit`}
          value={unit}
          onChange={(event) => setUnit(event.target.value)}
          disabled={busy}
        >
          <option value="hours">hours</option>
          <option value="days">days</option>
        </Select>
      </Field>
      <Button type="submit" disabled={busy}>
        Snooze
      </Button>
    </form>
  )
}

export function SnoozeCard({
  scope,
  busy,
  perform,
}: {
  scope: ScopeView
  busy: boolean
  perform: Perform
}) {
  if (!scope.card) return null
  const cardId = scope.card.id
  return (
    <section className="initiative-card" aria-label={`Snooze ${scope.name}`}>
      <h3>Snooze {scope.name}</h3>
      <p>Pause new proactive work here. Already accepted work can finish.</p>
      <div className="initiative-choices">
        {scope.card.choices.map((choice) => (
          <Button
            key={choice.id}
            disabled={busy}
            onClick={() => {
              void perform('snooze', {
                workspaceId: scope.workspaceId,
                cardId,
                until: choice.until,
              })
            }}
          >
            <span>{choice.label}</span>
            <small>{choice.resolved}</small>
          </Button>
        ))}
      </div>
      <DurationForm
        busy={busy}
        onSnooze={(duration) =>
          perform('snooze', {
            workspaceId: scope.workspaceId,
            cardId,
            ...duration,
          })
        }
      />
      <Button
        variant="ghost"
        disabled={busy}
        onClick={() => {
          void perform('dismissCard', { workspaceId: scope.workspaceId, cardId })
        }}
      >
        Dismiss
      </Button>
    </section>
  )
}

export function ScopeStatus({
  scope,
  view,
  busy,
  perform,
}: {
  scope: ScopeView
  view: InitiativeView
  busy: boolean
  perform: Perform
}) {
  const localSnooze = scope.snoozedUntil !== null && scope.snoozedUntil > Date.now()
  const appSnooze = view.appSnoozedUntil !== null && view.appSnoozedUntil > Date.now()
  return (
    <div className="initiative-status">
      {scope.halted && <p>Proactive work is halted here. Resume this scope individually.</p>}
      {localSnooze && scope.snoozedUntil !== null && (
        <p>Snoozed until {resolvedDate(scope.snoozedUntil, view.timezone)}.</p>
      )}
      {(scope.halted || localSnooze) && (
        <Button
          disabled={busy}
          onClick={() => {
            void perform('resume', { workspaceId: scope.workspaceId, endSnooze: !scope.halted })
          }}
        >
          {scope.halted ? 'Resume after halt' : 'End snooze'}
        </Button>
      )}
      {appSnooze && view.appSnoozedUntil !== null && (
        <p>
          App-wide snooze remains until {resolvedDate(view.appSnoozedUntil, view.timezone)}, even
          after resuming this scope.
        </p>
      )}
    </div>
  )
}

function ScopePolicy({
  scope,
  busy,
  perform,
}: {
  scope: ScopeView
  busy: boolean
  perform: Perform
}) {
  const id = useId()
  const [selection, setSelection] = useState<string>(scope.mode === 'off' ? 'off' : scope.level)
  return (
    <form
      className="initiative-controls"
      onSubmit={(event) => {
        event.preventDefault()
        const level = decodeLevel(selection)
        void perform('configure', {
          workspaceId: scope.workspaceId,
          mode: level === 'off' ? 'off' : 'adaptive',
          level,
        })
      }}
    >
      <Field htmlFor={id}>
        Generic check-ins
        <Select
          id={id}
          value={selection}
          onChange={(event) => setSelection(event.target.value)}
          disabled={busy}
        >
          {levels.map((level) => (
            <option value={level} key={level}>
              {level === 'off' ? 'Off' : `Adaptive · ${level}`}
            </option>
          ))}
        </Select>
      </Field>
      <Button type="submit" disabled={busy}>
        Save mode
      </Button>
    </form>
  )
}

export function ScopeControls({
  scope,
  view,
  busy,
  perform,
}: {
  scope: ScopeView
  view: InitiativeView
  busy: boolean
  perform: Perform
}) {
  return (
    <section className="initiative-scope" aria-label={scope.name}>
      <h3>{scope.name}</h3>
      <ScopeStatus scope={scope} view={view} busy={busy} perform={perform} />
      <ScopePolicy
        key={`${scope.mode}:${scope.level}`}
        scope={scope}
        busy={busy}
        perform={perform}
      />
      <p className="initiative-hint">
        Off disables generic check-ins, not explicit schedules or accepted work.
      </p>
      {scope.card ? (
        <SnoozeCard scope={scope} busy={busy} perform={perform} />
      ) : (
        <Button
          disabled={busy}
          onClick={() => {
            void perform('presentCard', { workspaceId: scope.workspaceId })
          }}
        >
          Snooze this scope…
        </Button>
      )}
    </section>
  )
}
