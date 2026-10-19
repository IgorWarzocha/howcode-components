import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button, Input } from '@howaboua/howcode-sdk/ui/controls'
import { RetainedWorkspaceSurface } from '@howaboua/howcode-sdk/workspace-surfaces'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { decodePage, decodeSnapshot, type InspectionEntry } from './contracts.js'
import './inspector.css'

type InspectorProps = { host: PluginRendererHost; conversationId: string }
type EntryNode = { entry: InspectionEntry; children: EntryNode[] }

function entryTree(entries: InspectionEntry[], query: string): EntryNode[] {
  const nodes = new Map(entries.map((entry) => [entry.id, { entry, children: [] as EntryNode[] }]))
  const roots: EntryNode[] = []
  for (const node of nodes.values()) {
    const siblings = node.entry.parentId === null ? roots : nodes.get(node.entry.parentId)?.children
    siblings?.push(node)
  }
  const clean = query.trim().toLocaleLowerCase()
  const filter = (items: EntryNode[]): EntryNode[] =>
    items.flatMap((node) => {
      if (
        !clean ||
        `${node.entry.label} ${node.entry.category}`.toLocaleLowerCase().includes(clean)
      )
        return [node]
      const children = filter(node.children)
      return children.length === 0 ? [] : [{ ...node, children }]
    })
  return filter(roots)
}

function EntryRow({
  node,
  selected,
  onSelect,
  searching,
}: {
  node: EntryNode
  selected: string | undefined
  onSelect: (id: string) => void
  searching: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const open = expanded || searching
  return (
    <li>
      <div className="context-inspector-row">
        {node.children.length > 0 ? (
          <Button
            variant="ghost"
            aria-expanded={open}
            aria-label={`${open ? 'Collapse' : 'Expand'} ${node.entry.label}`}
            disabled={searching}
            onClick={() => setExpanded(!expanded)}
          >
            {open ? '⌄' : '›'}
          </Button>
        ) : (
          <span className="context-inspector-leaf" />
        )}
        <Button
          variant="ghost"
          className="context-inspector-entry"
          aria-pressed={selected === node.entry.id}
          onClick={() => onSelect(node.entry.id)}
        >
          <span>{node.entry.label}</span>
          <span className="context-inspector-count">
            ≈{node.entry.estimatedTokens.toLocaleString()}
          </span>
        </Button>
      </div>
      {open && node.children.length > 0 && (
        <ol>
          {node.children.map((nodeChild) => (
            <EntryRow
              key={nodeChild.entry.id}
              node={nodeChild}
              selected={selected}
              onSelect={onSelect}
              searching={searching}
            />
          ))}
        </ol>
      )}
    </li>
  )
}

function Reader({ host, conversationId, entry }: InspectorProps & { entry: InspectionEntry }) {
  const [offset, setOffset] = useState(0)
  const page = useQuery({
    queryKey: ['content', conversationId, entry.id, entry.revision, offset],
    queryFn: async () =>
      decodePage(
        await host.request<unknown>('content', {
          conversationId,
          id: entry.id,
          revision: entry.revision,
          offset,
        }),
      ),
    retry: false,
    staleTime: 0,
  })
  return (
    <section className="context-inspector-reader" aria-label="Selected content">
      <h3>{entry.label}</h3>
      <p className="context-inspector-hint">
        {entry.category} · ≈{entry.estimatedTokens.toLocaleString()} tokens
      </p>
      {page.isPending && <p role="status">Loading content...</p>}
      {page.error && <p role="alert">{page.error.message}</p>}
      {page.data && (
        <>
          <p className="context-inspector-hint">
            Characters {page.data.offset.toLocaleString()} to{' '}
            {(page.data.offset + page.data.text.length).toLocaleString()} of{' '}
            {page.data.characters.toLocaleString()}
          </p>
          <pre>{page.data.text || '(Empty)'}</pre>
        </>
      )}
      <nav aria-label="Content pages">
        <Button
          disabled={offset === 0 || page.isFetching}
          onClick={() => setOffset(Math.max(0, offset - 64 * 1024))}
        >
          Previous page
        </Button>
        <Button
          disabled={page.data?.nextOffset == null || page.isFetching || page.isError}
          onClick={() => {
            if (page.data?.nextOffset != null) setOffset(page.data.nextOffset)
          }}
        >
          Next page
        </Button>
      </nav>
    </section>
  )
}

function Inspector({ host, conversationId }: InspectorProps) {
  const snapshot = useQuery({
    queryKey: ['snapshot', conversationId],
    queryFn: async () =>
      decodeSnapshot(await host.request<unknown>('snapshot', { conversationId })),
    retry: false,
    staleTime: Infinity,
  })
  const [selectedId, setSelectedId] = useState<string>()
  const [query, setQuery] = useState('')
  const filterId = useId()
  const selected =
    snapshot.data?.entries.find((entry) => entry.id === selectedId) ?? snapshot.data?.entries[0]
  const nodes = entryTree(snapshot.data?.entries ?? [], query)
  return (
    <section className="context-inspector" aria-label="Context inspector">
      <header>
        <h2>Context inspector</h2>
        <Button
          disabled={snapshot.isFetching}
          onClick={() => {
            void snapshot.refetch()
          }}
        >
          Refresh
        </Button>
      </header>
      <p className="context-inspector-hint">
        Committed native context. Prompt sections may change at the next model request. Offered
        tools and configuration are current.
      </p>
      {snapshot.data && (
        <div className="context-inspector-summary">
          <strong>≈{snapshot.data.estimatedTokens.toLocaleString()} tokens</strong>
          {snapshot.data.capacity !== null && (
            <span> / {snapshot.data.capacity.toLocaleString()} model capacity</span>
          )}
          {snapshot.data.capacity !== null && snapshot.data.capacity > 0 && (
            <meter
              aria-label="Estimated context against model capacity"
              min={0}
              max={snapshot.data.capacity}
              value={Math.min(snapshot.data.estimatedTokens, snapshot.data.capacity)}
            />
          )}
          <p className="context-inspector-hint">
            Estimate: native context JSON characters ÷ 4, including metadata. Not provider token
            usage. Tool inventory and configuration are separate; parent and child counts overlap.
          </p>
        </div>
      )}
      {snapshot.isPending && <p role="status">Loading context...</p>}
      {snapshot.error && <p role="alert">{snapshot.error.message} Refresh to retry.</p>}
      {snapshot.data && (
        <div className="context-inspector-workbench">
          <section className="context-inspector-index" aria-label="Context entries">
            <label htmlFor={filterId}>Filter entries</label>
            <Input
              id={filterId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {nodes.length === 0 ? (
              <p>No matches.</p>
            ) : (
              <ol>
                {nodes.map((node) => (
                  <EntryRow
                    key={node.entry.id}
                    node={node}
                    selected={selected?.id}
                    onSelect={setSelectedId}
                    searching={query.trim() !== ''}
                  />
                ))}
              </ol>
            )}
          </section>
          {selected && (
            <Reader
              key={`${selected.id}:${selected.revision}`}
              host={host}
              conversationId={conversationId}
              entry={selected}
            />
          )}
        </div>
      )}
    </section>
  )
}

function ConversationContent(props: InspectorProps) {
  const [client] = useState(
    () =>
      new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, gcTime: 0 } } }),
  )
  if (!props.host.enabled) return null
  return (
    <RetainedWorkspaceSurface
      id="context-inspector"
      title="Context inspector"
      initialPlacement="main"
      content={
        <QueryClientProvider client={client}>
          <Inspector key={props.conversationId} {...props} />
        </QueryClientProvider>
      }
    />
  )
}

export default { ConversationContent } satisfies PluginRendererContribution
