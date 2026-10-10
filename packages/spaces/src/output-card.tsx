import { copyText } from '@howaboua/howcode-sdk/clipboard'
import type { OutputRenderer } from '@howaboua/howcode-sdk/outputs'
import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button, Checkbox } from '@howaboua/howcode-sdk/ui/controls'
import type { Listing } from './contracts.js'
import { RevisionPicker } from './revision-picker.js'

export function OutputCard({
  entry,
  renderer,
  host,
  selected,
  onSelect,
  onOpen,
  perform,
  setStatus,
}: {
  entry: Listing['entries'][number]
  renderer: OutputRenderer | undefined
  host: PluginRendererHost
  selected: boolean
  onSelect: (selected: boolean) => void
  onOpen: (revision?: number) => void
  perform: (operation: () => Promise<void>) => Promise<void>
  setStatus: (status: string) => void
}) {
  const available = entry.available && !!renderer
  const Thumbnail = renderer?.Thumbnail
  return (
    <li className="spaces-output" data-selected={selected ? 'true' : 'false'}>
      <Button
        type="button"
        className="spaces-output-preview"
        disabled={!available}
        onClick={() => onOpen()}
        aria-label={`Open ${entry.metadata.name}`}
      >
        {available && Thumbnail && renderer ? (
          <Thumbnail host={renderer.host} id={entry.metadata.id} />
        ) : (
          <span>{available ? entry.metadata.name : 'Preview unavailable'}</span>
        )}
      </Button>
      <div className="spaces-output-heading">
        <Button
          type="button"
          className="spaces-output-title"
          disabled={!available}
          onClick={() => onOpen()}
        >
          {entry.metadata.name}
        </Button>
        <Checkbox
          aria-label={`Select ${entry.metadata.name}`}
          checked={selected}
          onChange={(event) => onSelect(event.target.checked)}
        />
      </div>
      <span className="spaces-meta">
        {entry.collection || 'Unfiled'} ·{' '}
        <time dateTime={entry.metadata.updatedAt}>
          {new Date(entry.metadata.updatedAt).toLocaleDateString()}
        </time>
        {available ? '' : ' · Unavailable'}
      </span>
      <details className="spaces-output-options">
        <summary>Details & history</summary>
        <div className="spaces-toolbar">
          <RevisionPicker
            key={`${entry.metadata.updatedAt}:${entry.available}`}
            host={host}
            target={{ producer: entry.producer, id: entry.metadata.id }}
            available={available && entry.capabilities.includes('revisions')}
            onOpen={onOpen}
          />
        </div>
        <dl className="spaces-output-details">
          <dt>ID</dt>
          <dd>
            <code>{entry.metadata.id}</code>
          </dd>
          <dt>Chat</dt>
          <dd>
            <code>{entry.metadata.conversationId}</code>
          </dd>
          <dt>Version</dt>
          <dd>{entry.metadata.revision}</dd>
          {entry.metadata.path ? (
            <>
              <dt>{entry.metadata.path.kind === 'directory' ? 'Folder' : 'File'}</dt>
              <dd>
                <code>{entry.metadata.path.value}</code>
              </dd>
            </>
          ) : null}
        </dl>
        <div className="spaces-toolbar">
          <Button
            type="button"
            onClick={() =>
              void perform(async () => {
                await copyText(entry.metadata.id)
                setStatus('ID copied.')
              })
            }
          >
            Copy ID
          </Button>
          {entry.metadata.path ? (
            <Button
              type="button"
              disabled={!entry.available}
              onClick={() =>
                void perform(async () => {
                  if (!entry.metadata.path) return
                  await copyText(entry.metadata.path.value)
                  setStatus('Path copied.')
                })
              }
            >
              Copy path
            </Button>
          ) : null}
        </div>
      </details>
    </li>
  )
}
