import { Button, Field, Select } from '@howaboua/howcode-sdk/ui/controls'
import { useState } from 'react'
import { type AwarenessConfig, decodeConfig, object, string } from './contracts.js'
import { Conflict } from './settings-conflict.js'
import type { Configuration } from './settings-state.js'

function CommentDraft({
  workspaceId,
  workspaceName,
  config,
  pending,
  perform,
  onDirty,
}: Configuration & {
  config: AwarenessConfig
  workspaceId: string
  workspaceName: string
  onDirty: (dirty: boolean) => void
}) {
  const current = config.comments.find((entry) => entry.workspaceId === workspaceId)?.text ?? ''
  const [base, setBase] = useState(current)
  const [text, setText] = useState(current)
  const [saved, setSaved] = useState(false)
  const conflict = current !== base
  const dirty = text !== base
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (conflict) return
        void perform(
          'comment',
          { revision: config.revision, workspaceId, text },
          decodeConfig,
        ).then((next) => {
          if (!next) return
          const value = next.comments.find((entry) => entry.workspaceId === workspaceId)?.text ?? ''
          setBase(value)
          setText(value)
          setSaved(true)
          onDirty(false)
        })
      }}
    >
      <fieldset className="awareness-fields" disabled={Boolean(pending)}>
        <Field>
          Comment for {workspaceName}
          <textarea
            className="hc-input"
            rows={3}
            maxLength={2000}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setSaved(false)
              onDirty(event.target.value !== base)
            }}
          />
        </Field>
        <p className="awareness-help">Up to 2,000 characters. Save an empty comment to clear it.</p>
        {conflict && (
          <Conflict
            onReload={() => {
              setBase(current)
              setText(current)
              onDirty(false)
              setSaved(false)
            }}
            onKeep={() => {
              setBase(current)
              onDirty(text !== current)
              setSaved(false)
            }}
          />
        )}
        <div className="awareness-actions">
          <Button type="submit" disabled={!dirty || conflict}>
            {pending === 'comment' ? 'Saving comment…' : 'Save comment'}
          </Button>
          <Button
            disabled={!dirty}
            onClick={() => {
              setBase(current)
              setText(current)
              onDirty(false)
              setSaved(false)
            }}
          >
            Discard comment edits
          </Button>
        </div>
        {saved && !dirty && !conflict && <p role="status">Comment saved.</p>}
      </fieldset>
    </form>
  )
}

type Workspace = { id: string; name: string; path: string | null }
function decodeWorkspaces(value: unknown): Workspace[] {
  if (!Array.isArray(value)) throw new Error('Expected a workspace list.')
  const workspaces = value.map((entry) => {
    const workspace = object(entry)
    return {
      id: string(workspace.id, 'workspace ID'),
      name: string(workspace.name, 'workspace name'),
      path: workspace.path === null ? null : string(workspace.path, 'workspace path'),
    }
  })
  if (new Set(workspaces.map((workspace) => workspace.id)).size !== workspaces.length)
    throw new Error('Duplicate workspace IDs.')
  return workspaces
}

export function Comments(props: Configuration & { config: AwarenessConfig }) {
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null)
  const [workspaceId, setWorkspaceId] = useState('')
  const [target, setTarget] = useState<Workspace | null>(null)
  const [dirty, setDirty] = useState(false)
  const selected = workspaces?.find((workspace) => workspace.id === workspaceId)
  return (
    <section>
      <h3>Workspace comments</h3>
      <div className="awareness-actions">
        <Button
          disabled={Boolean(props.pending)}
          onClick={() => {
            void props.perform('workspaces', {}, decodeWorkspaces).then((next) => {
              if (next) setWorkspaces(next)
            })
          }}
        >
          {props.pending === 'workspaces'
            ? 'Loading workspaces…'
            : workspaces
              ? 'Reload workspaces'
              : 'Load workspaces'}
        </Button>
      </div>
      {workspaces?.length === 0 && (
        <p role="status">No enrolled workspaces. Enrol a candidate to add a comment.</p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!dirty && selected) setTarget(selected)
        }}
      >
        <fieldset className="awareness-fields" disabled={Boolean(props.pending) || dirty}>
          <div className="awareness-row">
            <Field>
              Workspace
              <Select
                required
                disabled={!workspaces || workspaces.length === 0}
                value={selected ? workspaceId : ''}
                onChange={(event) => setWorkspaceId(event.target.value)}
              >
                <option value="" disabled>
                  {workspaces ? 'Choose a workspace' : 'Load workspaces first'}
                </option>
                {workspaces?.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>
                    {workspace.name}
                    {workspace.path ? ` — ${workspace.path}` : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" disabled={!selected}>
              Edit comment
            </Button>
          </div>
        </fieldset>
      </form>
      {dirty && (
        <p className="awareness-help">Save or discard this comment before changing workspace.</p>
      )}
      {target && (
        <CommentDraft
          key={target.id}
          {...props}
          workspaceId={target.id}
          workspaceName={target.name}
          onDirty={setDirty}
        />
      )}
    </section>
  )
}
