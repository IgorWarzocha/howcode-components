import { useOutputRenderers } from '@howaboua/howcode-sdk/outputs'
import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button, Field, Input } from '@howaboua/howcode-sdk/ui/controls'
import { InlineSelect } from '@howaboua/howcode-sdk/ui/inline-select'
import { useWorkspaceSurfaceHost } from '@howaboua/howcode-sdk/workspace-surfaces'
import { useCallback, useEffect, useId, useState } from 'react'
import { BatchConfirmation } from './batch-confirmation.js'
import type { Entry, Target } from './contracts.js'
import { OutputCard } from './output-card.js'
import { useCatalogue } from './use-catalogue.js'
import './spaces.css'

const key = (entry: Entry) => JSON.stringify([entry.producer, entry.metadata.id])
function outputSurfaceId(target: Target & { revision?: number }) {
  return `spaces:output:${JSON.stringify([target.producer, target.id, target.revision ?? 'latest'])}`
}
type OpenTarget = Target & { revision?: number }
function OpenOutput({
  target,
  onClose,
}: {
  target: OpenTarget
  onClose: (target: OpenTarget) => void
}) {
  const { producer, id, revision } = target
  const close = useCallback(() => onClose(target), [onClose, target])
  const renderers = useOutputRenderers()
  const renderer = renderers.find((item) => item.name === producer)
  const { host, surfaces } = useWorkspaceSurfaceHost()
  const surfaceId = outputSurfaceId({
    producer,
    id,
    ...(revision === undefined ? {} : { revision }),
  })
  const registered = surfaces.some((surface) => surface.id === surfaceId)
  useEffect(() => {
    if (registered) host.selectMain(surfaceId)
  }, [host, registered, surfaceId])
  if (!renderer) return <p role="alert">Producer not installed. Content has not been deleted.</p>
  const Preview = renderer.Preview
  return (
    <Preview
      host={renderer.host}
      id={id}
      surfaceId={surfaceId}
      onClose={close}
      {...(revision === undefined ? {} : { revision })}
    />
  )
}

function Collection({
  host,
  onOpenWorkspace,
}: {
  host: PluginRendererHost
  onOpenWorkspace: () => void
}) {
  const renderers = useOutputRenderers()
  const { host: workspace } = useWorkspaceSurfaceHost()
  const { catalogue, error, status, loading, busy, perform, batch, setStatus } = useCatalogue(host)
  const controlId = useId()
  const [search, setSearch] = useState('')
  const [collection, setCollection] = useState('all')
  const [newCollection, setNewCollection] = useState('')
  const [selection, setSelection] = useState<Set<string>>(new Set())
  const [opened, setOpened] = useState<(Target & { revision?: number })[]>([])
  const [confirmation, setConfirmation] = useState<{
    operation: 'remove' | 'keepLatest'
    targets: Target[]
  } | null>(null)
  const close = useCallback(
    (target: OpenTarget) => {
      setOpened((current) => current.filter((item) => item !== target))
      workspace.selectMain('chat')
    },
    [workspace],
  )
  const selected = catalogue.entries.filter((entry) => selection.has(key(entry)))
  const targets = selected.map((entry) => ({ producer: entry.producer, id: entry.metadata.id }))
  const visible = catalogue.entries
    .filter(
      (entry) =>
        (collection === 'all' || `collection:${entry.collection}` === collection) &&
        [
          entry.metadata.name,
          entry.metadata.id,
          entry.metadata.kind,
          entry.metadata.path?.value ?? '',
          entry.collection,
          entry.metadata.conversationId,
          entry.metadata.updatedAt,
        ]
          .join('\n')
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) => b.metadata.updatedAt.localeCompare(a.metadata.updatedAt))
  function open(target: Target & { revision?: number }) {
    onOpenWorkspace()
    const id = outputSurfaceId(target)
    if (workspace.snapshot().some((surface) => surface.id === id)) workspace.selectMain(id)
    setOpened((current) => [
      ...current.filter(
        (item) =>
          !(
            item.id === target.id &&
            item.producer === target.producer &&
            item.revision === target.revision
          ),
      ),
      target,
    ])
  }
  return (
    <>
      <section className="spaces-panel">
        <h1 className="spaces-heading">Spaces</h1>
        <div className="spaces-body">
          <div className="spaces-toolbar">
            <Field>
              Search outputs{' '}
              <Input value={search} onChange={(event) => setSearch(event.target.value)} />
            </Field>
            <div className="hc-field">
              Collection{' '}
              <InlineSelect
                id={`${controlId}-collection`}
                label="Collection"
                value={collection}
                onChange={setCollection}
                options={[
                  { value: 'all', label: 'All outputs' },
                  { value: 'collection:', label: 'Unfiled' },
                  ...catalogue.collections.map((name) => ({
                    value: `collection:${name}`,
                    label: name,
                  })),
                ]}
              />
            </div>
            <details className="spaces-collection-create">
              <summary>New collection</summary>
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  void perform(async () => {
                    await host.request('collection', { name: newCollection })
                    setNewCollection('')
                  })
                }}
              >
                <Field>
                  New collection{' '}
                  <Input
                    value={newCollection}
                    onChange={(event) => setNewCollection(event.target.value)}
                    maxLength={100}
                  />
                </Field>
                <Button type="submit" disabled={busy || !newCollection.trim()}>
                  Create
                </Button>
              </form>
            </details>
          </div>
          {selected.length > 0 ? (
            <div className="spaces-toolbar spaces-batch-toolbar">
              <span>{selected.length} selected</span>
              <Button type="button" onClick={() => setSelection(new Set())}>
                Clear selection
              </Button>
              <Button
                type="button"
                disabled={busy || !selected.some((entry) => entry.capabilities.includes('remove'))}
                onClick={() => setConfirmation({ operation: 'remove', targets })}
              >
                Delete
              </Button>
              <Button
                type="button"
                disabled={
                  busy || !selected.some((entry) => entry.capabilities.includes('keepLatest'))
                }
                onClick={() => setConfirmation({ operation: 'keepLatest', targets })}
              >
                Keep latest only
              </Button>
              <div className="hc-field">
                Move selected to{' '}
                <InlineSelect
                  id={`${controlId}-move`}
                  label="Move selected to"
                  value=""
                  disabled={busy || selected.length === 0}
                  onChange={(destination) => {
                    if (destination)
                      void perform(async () => {
                        await host.request('organise', {
                          collection: destination.slice('collection:'.length),
                          targets,
                        })
                        setSelection(new Set())
                      })
                  }}
                  options={[
                    { value: '', label: 'Choose collection', disabled: true },
                    { value: 'collection:', label: 'Unfiled' },
                    ...catalogue.collections.map((name) => ({
                      value: `collection:${name}`,
                      label: name,
                    })),
                  ]}
                />
              </div>
            </div>
          ) : null}
          <p role="status">{loading ? 'Loading outputs' : status}</p>
          {error ? (
            <p role="alert" className="spaces-error">
              {error}
            </p>
          ) : null}
          {catalogue.errors.map((message) => (
            <p role="alert" key={message}>
              {message}
            </p>
          ))}
          {visible.length === 0 && !loading && !error ? (
            <p>No outputs in this collection.</p>
          ) : null}
          <ul className="spaces-entries">
            {visible.map((entry) => (
              <OutputCard
                key={key(entry)}
                entry={entry}
                host={host}
                renderer={renderers.find((renderer) => renderer.name === entry.producer)}
                selected={selection.has(key(entry))}
                onSelect={(checked) =>
                  setSelection((current) => {
                    const next = new Set(current)
                    if (checked) next.add(key(entry))
                    else next.delete(key(entry))
                    return next
                  })
                }
                onOpen={(revision) =>
                  open({
                    producer: entry.producer,
                    id: entry.metadata.id,
                    ...(revision === undefined ? {} : { revision }),
                  })
                }
                perform={perform}
                setStatus={setStatus}
              />
            ))}
          </ul>
        </div>
      </section>
      {opened.map((item) => (
        <OpenOutput key={JSON.stringify(item)} target={item} onClose={close} />
      ))}
      {confirmation ? (
        <BatchConfirmation
          operation={confirmation.operation}
          count={confirmation.targets.length}
          onClose={() => setConfirmation(null)}
          onConfirm={() => {
            const { operation, targets: confirmed } = confirmation
            setConfirmation(null)
            void perform(async () => {
              setSelection(await batch(operation, confirmed))
            })
          }}
        />
      ) : null}
    </>
  )
}

export default {
  sidebarView: { label: 'Spaces', Content: Collection },
} satisfies PluginRendererContribution
