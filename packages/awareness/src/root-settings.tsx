import { Button, Field, Input, Select } from '@howaboua/howcode-sdk/ui/controls'
import { useRef, useState } from 'react'
import {
  type AwarenessConfig,
  type DiscoveryRoot,
  decodeConfig,
  type FolderPolicy,
  policy,
} from './contracts.js'
import { Conflict } from './settings-conflict.js'
import type { Configuration } from './settings-state.js'

function PolicySelect({
  value,
  onChange,
}: {
  value: FolderPolicy
  onChange: (next: FolderPolicy) => void
}) {
  return (
    <Field>
      Policy
      <Select value={value} onChange={(event) => onChange(policy(event.target.value))}>
        <option value="normal">Normal</option>
        <option value="observation-only">Observation only</option>
        <option value="off-limits">Off limits</option>
      </Select>
    </Field>
  )
}

type RootDraft = Omit<DiscoveryRoot, 'nested'> & {
  key: string
  nested: (DiscoveryRoot['nested'][number] & { key: string })[]
}
function rootDrafts(roots: DiscoveryRoot[]): RootDraft[] {
  return roots.map((root, index) => ({
    ...root,
    key: `saved-${index}`,
    nested: root.nested.map((entry, nestedIndex) => ({ ...entry, key: `saved-${nestedIndex}` })),
  }))
}
function rootValues(roots: RootDraft[]): DiscoveryRoot[] {
  return roots.map(({ path, role, priority, policy: rootPolicy, nested }) => ({
    path,
    role,
    priority,
    policy: rootPolicy,
    nested: nested.map(({ path: nestedPath, policy: nestedPolicy }) => ({
      path: nestedPath,
      policy: nestedPolicy,
    })),
  }))
}

function RootEditor({
  root,
  onChange,
  onRemove,
}: {
  root: RootDraft
  onChange: (next: RootDraft) => void
  onRemove: () => void
}) {
  const nextKey = useRef(0)
  return (
    <fieldset className="awareness-root">
      <legend>Discovery root</legend>
      <Field>
        Absolute folder path
        <Input
          required
          maxLength={2000}
          value={root.path}
          onChange={(event) => onChange({ ...root, path: event.target.value })}
        />
      </Field>
      <div className="awareness-row">
        <Field>
          Role
          <Input
            maxLength={2000}
            value={root.role}
            onChange={(event) => onChange({ ...root, role: event.target.value })}
          />
        </Field>
        <Field>
          Priority (−100 to 100)
          <Input
            type="number"
            required
            min={-100}
            max={100}
            step={1}
            value={Number.isNaN(root.priority) ? '' : root.priority}
            onChange={(event) => onChange({ ...root, priority: event.target.valueAsNumber })}
          />
        </Field>
        <PolicySelect
          value={root.policy}
          onChange={(value) => onChange({ ...root, policy: value })}
        />
      </div>
      <p className="awareness-help">
        Nested policies use relative paths within this root. Restrictions accumulate; nested
        policies cannot relax a parent policy.
      </p>
      {root.nested.map((entry) => (
        <div className="awareness-row" key={entry.key}>
          <Field>
            Relative folder path
            <Input
              required
              maxLength={2000}
              value={entry.path}
              onChange={(event) =>
                onChange({
                  ...root,
                  nested: root.nested.map((item) =>
                    item.key === entry.key ? { ...item, path: event.target.value } : item,
                  ),
                })
              }
            />
          </Field>
          <PolicySelect
            value={entry.policy}
            onChange={(value) =>
              onChange({
                ...root,
                nested: root.nested.map((item) =>
                  item.key === entry.key ? { ...item, policy: value } : item,
                ),
              })
            }
          />
          <Button
            onClick={() =>
              onChange({ ...root, nested: root.nested.filter((item) => item.key !== entry.key) })
            }
          >
            Remove nested policy
          </Button>
        </div>
      ))}
      <div className="awareness-actions">
        <Button
          disabled={root.nested.length >= 100}
          onClick={() =>
            onChange({
              ...root,
              nested: [
                ...root.nested,
                { key: `new-${nextKey.current++}`, path: '', policy: 'normal' },
              ],
            })
          }
        >
          Add nested policy
        </Button>
        <Button onClick={onRemove}>Remove root</Button>
      </div>
    </fieldset>
  )
}

export function Roots({ config, pending, perform }: Configuration & { config: AwarenessConfig }) {
  const [base, setBase] = useState(config.roots)
  const [draft, setDraft] = useState(() => rootDrafts(config.roots))
  const [saved, setSaved] = useState(false)
  const nextKey = useRef(0)
  const conflict = JSON.stringify(base) !== JSON.stringify(config.roots)
  const dirty = JSON.stringify(base) !== JSON.stringify(rootValues(draft))
  return (
    <section>
      <h3>Discovery roots</h3>
      <p className="awareness-help">
        Only chosen roots are searched. Removing a root changes configuration only; folders and
        enrolled workspaces remain.
      </p>
      <p className="awareness-help">
        Observation only permits information, not extra work. Off limits excludes discovery and
        attention; it is not a filesystem sandbox.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (conflict) return
          void perform(
            'configure',
            { revision: config.revision, roots: rootValues(draft) },
            decodeConfig,
          ).then((next) => {
            if (!next) return
            setBase(next.roots)
            setDraft(rootDrafts(next.roots))
            setSaved(true)
          })
        }}
      >
        <fieldset className="awareness-fields" disabled={Boolean(pending)}>
          {draft.length === 0 && (
            <p>No discovery roots. Add a root to enable on-demand discovery.</p>
          )}
          {draft.map((root) => (
            <RootEditor
              key={root.key}
              root={root}
              onChange={(next) => {
                setDraft(draft.map((entry) => (entry.key === root.key ? next : entry)))
                setSaved(false)
              }}
              onRemove={() => {
                setDraft(draft.filter((entry) => entry.key !== root.key))
                setSaved(false)
              }}
            />
          ))}
          {conflict && (
            <Conflict
              onReload={() => {
                setBase(config.roots)
                setDraft(rootDrafts(config.roots))
                setSaved(false)
              }}
              onKeep={() => {
                setBase(config.roots)
                setSaved(false)
              }}
            />
          )}
          <div className="awareness-actions">
            <Button
              disabled={draft.length >= 50}
              onClick={() => {
                setDraft([
                  ...draft,
                  {
                    key: `new-${nextKey.current++}`,
                    path: '',
                    role: '',
                    priority: 0,
                    policy: 'normal',
                    nested: [],
                  },
                ])
                setSaved(false)
              }}
            >
              Add root
            </Button>
            <Button type="submit" disabled={conflict || !dirty}>
              {pending === 'configure' ? 'Saving roots…' : 'Save roots'}
            </Button>
          </div>
          {dirty && (
            <p className="awareness-help">Unsaved root changes. Discovery uses saved roots.</p>
          )}
          {saved && !dirty && !conflict && <p role="status">Roots saved.</p>}
        </fieldset>
      </form>
    </section>
  )
}
