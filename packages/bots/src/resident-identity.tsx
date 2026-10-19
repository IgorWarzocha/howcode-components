import { Button, Checkbox, Field, Input } from '@howaboua/howcode-sdk/ui/controls'
import { useEffect, useId, useRef, useState } from 'react'
import {
  RESIDENT_DEFAULT_EXTENSIONS,
  type Resident,
  type ResidentView,
} from './resident-contracts.js'

export function ResidentIdentity({
  resident,
  availableExtensions,
  pending,
  onSave,
  onCancel,
}: {
  resident: Resident | null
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
  const [name, setName] = useState(resident?.name ?? '')
  const [instructions, setInstructions] = useState(resident?.instructions ?? '')
  const [original, setOriginal] = useState(resident)
  const [extensions, setExtensions] = useState(resident?.extensions ?? RESIDENT_DEFAULT_EXTENSIONS)
  const changed = Boolean(
    resident &&
      original &&
      (resident.name !== original.name ||
        resident.instructions !== original.instructions ||
        resident.extensions.join('\n') !== original.extensions.join('\n')),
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
        if (!changed) void onSave({ name, instructions }, extensions, resident?.revision)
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
      <details className="bots-resident-tools">
        <summary>Tools for new conversations</summary>
        <p>Choose a basic bundle here. Customize each conversation with its Composer tools.</p>
        <fieldset disabled={pending}>
          <legend className="bots-visually-hidden">Available tool bundles</legend>
          {Array.from(
            new Set([...extensions, ...availableExtensions.map((item) => item.name)]),
          ).map((extensionName) => {
            const available = availableExtensions.find((item) => item.name === extensionName)
            return (
              <label
                key={extensionName}
                htmlFor={`${id}-${extensionName}`}
                title={available?.tools.join(', ')}
              >
                <Checkbox
                  id={`${id}-${extensionName}`}
                  checked={extensions.includes(extensionName)}
                  onChange={(event) => {
                    setExtensions(
                      event.target.checked
                        ? [...extensions, extensionName]
                        : extensions.filter((item) => item !== extensionName),
                    )
                  }}
                />
                <span>
                  {extensionName}
                  {!available && ' (unavailable)'}
                </span>
              </label>
            )
          })}
        </fieldset>
      </details>
      {changed && resident && (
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
          {pending ? 'Saving…' : resident ? 'Save' : 'Set up assistant'}
        </Button>
        {resident && (
          <Button disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
