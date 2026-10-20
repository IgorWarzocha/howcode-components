import { isComposerThinkingLevel } from '@howaboua/howcode-sdk/composer-thinking-level'
import type { ComposerThinkingLevel } from '@howaboua/howcode-sdk/desktop-composer-contracts'
import { Button, Checkbox, Field, Input, Select } from '@howaboua/howcode-sdk/ui/controls'
import { useEffect, useId, useRef, useState } from 'react'
import {
  type InitiativeChoice,
  type LaunchChoice,
  RESIDENT_DEFAULT_EXTENSIONS,
  RESIDENT_EXTENSION,
  type Resident,
  type ResidentSetupInput,
  type ResidentView,
  type SetupModel,
} from './resident-contracts.js'

const capabilityLabels: Record<string, string> = {
  'coding-tools': 'Files and commands',
  'howaboua.context': 'Notes and context',
  'howaboua.agents': 'Delegation',
  'howaboua.board': 'Board',
  'howcode.app-control': 'Howcode controls',
  'howcode.initiative': 'Initiative controls',
  'workspace-awareness': 'Workspace overview',
  '@howaboua/howcode-bots.resident_setup': 'Assistant configuration',
  '@howaboua/howcode-bots.workspace_bot': 'Workspace identity',
  '@howaboua/howcode-pulses.workspace_pulses': 'Schedules',
  '@howaboua/howcode-reminders.reminders': 'Reminders',
}
const packageScopePattern = /^@[^/]+\//
const builtinNamespacePattern = /^(howcode[-.]|howaboua\.)/
const capabilityWordSeparator = /[._/-]+/g
function capabilityLabel(name: string) {
  const known = capabilityLabels[name]
  if (known) return known
  const words = name
    .replace(packageScopePattern, '')
    .replace(builtinNamespacePattern, '')
    .replace(capabilityWordSeparator, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function ResidentCapabilities({
  availableExtensions,
  extensions,
  pending,
  onChange,
}: {
  availableExtensions: ResidentView['availableExtensions']
  extensions: string[]
  pending: boolean
  onChange: (extensions: string[]) => void
}) {
  const id = useId()
  return (
    <details className="bots-resident-tools">
      <summary>Default capabilities</summary>
      <p>For new assistant conversations. Use Tools in a chat to change its current access.</p>
      <fieldset disabled={pending}>
        <legend className="bots-visually-hidden">Available capabilities</legend>
        {Array.from(new Set([...extensions, ...availableExtensions.map((item) => item.name)]))
          .filter((name) => name !== RESIDENT_EXTENSION)
          .map((name) => {
            const available = availableExtensions.find((item) => item.name === name)
            return (
              <label key={name} htmlFor={`${id}-${name}`} title={available?.tools.join(', ')}>
                <Checkbox
                  id={`${id}-${name}`}
                  checked={extensions.includes(name)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...extensions, name]
                        : extensions.filter((item) => item !== name),
                    )
                  }
                />
                <span>
                  {capabilityLabel(name)}
                  {!available && ' (unavailable)'}
                </span>
              </label>
            )
          })}
      </fieldset>
    </details>
  )
}

function InitiativePreferences({
  value,
  pending,
  onChange,
}: {
  value: InitiativeChoice
  pending: boolean
  onChange: (value: InitiativeChoice) => void
}) {
  const id = useId()
  return (
    <fieldset className="bots-setup-group" disabled={pending}>
      <legend>Initiative</legend>
      <Field htmlFor={`${id}-initiative`}>
        When to take initiative
        <Select
          id={`${id}-initiative`}
          value={value.mode}
          onChange={(event) => {
            const mode = event.target.value
            if (mode === 'sidequests') onChange({ mode })
            if (mode === 'fixed') onChange({ mode, everyMinutes: 60 })
            if (mode === 'adaptive') onChange({ mode, level: 'normal' })
          }}
        >
          <option value="sidequests">Conversational sidequests only</option>
          <option value="fixed">At a fixed interval</option>
          <option value="adaptive">Adapt to my activity</option>
        </Select>
      </Field>
      {value.mode === 'fixed' && (
        <Field htmlFor={`${id}-interval`}>
          Interval in minutes
          <Input
            id={`${id}-interval`}
            type="number"
            min={1}
            step={1}
            required
            value={Number.isNaN(value.everyMinutes) ? '' : value.everyMinutes}
            onChange={(event) =>
              onChange({ mode: 'fixed', everyMinutes: event.target.valueAsNumber })
            }
          />
        </Field>
      )}
      {value.mode === 'adaptive' && (
        <Field htmlFor={`${id}-level`}>
          Maximum frequency
          <Select
            id={`${id}-level`}
            value={value.level}
            onChange={(event) => {
              const level = event.target.value
              if (level === 'low' || level === 'normal' || level === 'high')
                onChange({ mode: 'adaptive', level })
            }}
          >
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
          </Select>
        </Field>
      )}
      <p className="bots-setup-note">
        Sidequests can continue after you leave; they do not schedule generic check-ins. Scheduled
        initiative needs Howcode running, not an open browser.
      </p>
    </fieldset>
  )
}

function selectedReasoning(
  model: ResidentView['setupModels']['available'][number] | undefined,
  level: ComposerThinkingLevel | null,
) {
  if (!model) return null
  if (level && model.thinkingLevels.includes(level)) return level
  return model.thinkingLevels.length === 1 ? model.thinkingLevels[0] : null
}

export function ResidentCreation({
  view,
  pending,
  onSave,
  onCancel,
  onRefreshModels,
}: {
  view: ResidentView
  pending: boolean
  onSave: (input: ResidentSetupInput) => Promise<void>
  onCancel: () => void
  onRefreshModels: () => void
}) {
  const id = useId()
  const resident = view.resident
  const [homeDirectory, setHomeDirectory] = useState(view.homeDirectory ?? '')
  const [model, setModel] = useState(view.setupModels.selected)
  const [thinkingLevel, setThinkingLevel] = useState<ComposerThinkingLevel | null>(null)
  const [launch, setLaunch] = useState<LaunchChoice>(
    resident?.setup?.launch ?? { mode: 'manual', autoRestart: false, surviveLogout: false },
  )
  const [initiative, setInitiative] = useState<InitiativeChoice>(
    resident?.setup?.initiative ?? { mode: 'sidequests' },
  )
  const [extensions, setExtensions] = useState(RESIDENT_DEFAULT_EXTENSIONS)
  const modelKey = (value: SetupModel) => `${value.provider}/${value.modelId}`
  const selectedModel = view.setupModels.available.find(
    (item) => model && modelKey(item) === modelKey(model),
  )
  const selectedThinkingLevel = selectedReasoning(selectedModel, thinkingLevel)
  const submitLabel = resident ? 'Save and open assistant' : 'Create assistant'
  return (
    <form
      className="bots-identity bots-setup"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault()
        const choices = { homeDirectory: homeDirectory.trim(), launch, initiative }
        if (resident) void onSave({ ...choices, revision: resident.revision })
        else if (selectedModel && selectedThinkingLevel)
          void onSave({
            ...choices,
            model: {
              provider: selectedModel.provider,
              modelId: selectedModel.modelId,
              thinkingLevel: selectedThinkingLevel,
            },
            extensions,
          })
      }}
    >
      {resident ? (
        <p className="bots-setup-note">
          Choose where {resident.name} works. Existing conversations stay where they are.
        </p>
      ) : (
        <div className="bots-setup-model">
          <Field htmlFor={`${id}-model`}>
            Model
            <Select
              id={`${id}-model`}
              required
              disabled={pending}
              value={selectedModel ? modelKey(selectedModel) : ''}
              onChange={(event) =>
                setModel(
                  view.setupModels.available.find(
                    (item) => modelKey(item) === event.target.value,
                  ) ?? null,
                )
              }
            >
              <option value="">Choose a connected model</option>
              {view.setupModels.available.map((item) => (
                <option key={modelKey(item)} value={modelKey(item)}>
                  {item.name} · {item.provider}
                </option>
              ))}
            </Select>
          </Field>
          {selectedModel && (
            <Field htmlFor={`${id}-reasoning`}>
              Reasoning
              <Select
                id={`${id}-reasoning`}
                required
                disabled={pending}
                value={selectedThinkingLevel ?? ''}
                onChange={(event) =>
                  setThinkingLevel(
                    isComposerThinkingLevel(event.target.value) ? event.target.value : null,
                  )
                }
              >
                <option value="">Choose a reasoning level</option>
                {selectedModel.thinkingLevels.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Button disabled={pending} onClick={onRefreshModels}>
            Refresh models
          </Button>
          {view.setupModels.available.length === 0 && (
            <p role="status">Connect an AI service, then refresh models.</p>
          )}
        </div>
      )}
      <Field htmlFor={`${id}-home`}>
        Assistant home folder
        <Input
          id={`${id}-home`}
          value={homeDirectory}
          required
          disabled={pending}
          readOnly={Boolean(resident?.homeWorkspaceId)}
          aria-describedby={`${id}-home-help`}
          onChange={(event) => setHomeDirectory(event.target.value)}
        />
      </Field>
      <p id={`${id}-home-help`} className="bots-setup-note">
        A folder on the server for your assistant’s work.
      </p>
      <fieldset className="bots-setup-group" disabled={pending}>
        <legend>Launch</legend>
        <Field htmlFor={`${id}-launch`}>
          Start Howcode
          <Select
            id={`${id}-launch`}
            value={launch.mode}
            onChange={(event) => {
              const mode = event.target.value
              if (mode === 'manual' || mode === 'login' || mode === 'boot')
                setLaunch({ ...launch, mode })
            }}
          >
            <option value="manual">When I launch it</option>
            <option value="login">When I sign in to the computer</option>
            <option value="boot">When the computer starts</option>
          </Select>
        </Field>
        <label className="bots-setup-check" htmlFor={`${id}-restart`}>
          <Checkbox
            id={`${id}-restart`}
            checked={launch.autoRestart}
            onChange={(event) => setLaunch({ ...launch, autoRestart: event.target.checked })}
          />
          Restart automatically after failure
        </label>
        <label className="bots-setup-check" htmlFor={`${id}-logout`}>
          <Checkbox
            id={`${id}-logout`}
            checked={launch.surviveLogout}
            onChange={(event) => setLaunch({ ...launch, surviveLogout: event.target.checked })}
          />
          Keep running after I sign out
        </label>
      </fieldset>
      <InitiativePreferences value={initiative} pending={pending} onChange={setInitiative} />
      {!resident && (
        <ResidentCapabilities
          availableExtensions={view.availableExtensions}
          extensions={extensions}
          pending={pending}
          onChange={setExtensions}
        />
      )}
      <div className="bots-controls">
        <Button disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={pending || !(resident || (selectedModel && selectedThinkingLevel))}
        >
          {pending ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}

export function ResidentIdentity({
  resident,
  homeDirectory,
  availableExtensions,
  pending,
  onSave,
  onCancel,
}: {
  resident: Resident
  homeDirectory: string | null
  availableExtensions: ResidentView['availableExtensions']
  pending: boolean
  onSave: (
    identity: { name: string; instructions: string },
    extensions: string[],
    revision?: number,
  ) => Promise<void>
  onCancel: () => void
}) {
  const id = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(resident.name)
  const [instructions, setInstructions] = useState(resident.instructions)
  const [original, setOriginal] = useState(resident)
  const [extensions, setExtensions] = useState(resident.extensions)
  const changed = Boolean(
    resident.name !== original.name ||
      resident.instructions !== original.instructions ||
      resident.extensions.join('\n') !== original.extensions.join('\n'),
  )
  useEffect(() => {
    nameInput.current?.focus()
  }, [])
  return (
    <form
      className="bots-identity"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault()
        if (!changed) void onSave({ name, instructions }, extensions, resident.revision)
      }}
    >
      <Field htmlFor={`${id}-name`}>
        Name
        <Input
          ref={nameInput}
          id={`${id}-name`}
          value={name}
          required
          disabled={pending}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      {homeDirectory && (
        <Field htmlFor={`${id}-home`}>
          Home folder
          <Input id={`${id}-home`} value={homeDirectory} readOnly />
        </Field>
      )}
      <Field htmlFor={`${id}-instructions`}>
        Instructions
        <textarea
          className="hc-input"
          id={`${id}-instructions`}
          rows={5}
          value={instructions}
          disabled={pending}
          onChange={(event) => setInstructions(event.target.value)}
        />
      </Field>
      <ResidentCapabilities
        availableExtensions={availableExtensions}
        extensions={extensions}
        pending={pending}
        onChange={setExtensions}
      />
      {changed && (
        <div>
          <p role="status">
            The identity changed while you were editing. Reload it or keep your edits before saving.
          </p>
          <div className="bots-controls">
            <Button
              disabled={pending}
              onClick={() => {
                setName(resident.name)
                setInstructions(resident.instructions)
                setExtensions(resident.extensions)
                setOriginal(resident)
              }}
            >
              Reload identity
            </Button>
            <Button disabled={pending} onClick={() => setOriginal(resident)}>
              Keep my edits
            </Button>
          </div>
        </div>
      )}
      <div className="bots-controls">
        <Button type="submit" disabled={pending || changed || !name.trim()}>
          {pending ? 'Saving…' : 'Save'}
        </Button>
        <Button disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
