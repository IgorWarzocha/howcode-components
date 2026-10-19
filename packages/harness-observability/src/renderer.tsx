import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button, Checkbox, Select } from '@howaboua/howcode-sdk/ui/controls'
import {
  RetainedWorkspaceSurface,
  WorkspaceSurfaceHeader,
} from '@howaboua/howcode-sdk/workspace-surfaces'
import { useId, useRef, useState } from 'react'
import type { View } from './contracts.js'
import { inventory, ToolTable } from './tool-table.js'
import { useUsage } from './use-usage.js'
import './tool-usage.css'

function Capabilities({
  host,
  conversationId,
  view,
  refresh,
}: {
  host: PluginRendererHost
  conversationId: string
  view: View
  refresh: () => void
}) {
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState('')
  const operation = useRef(false)
  const controlsId = useId()
  async function select(name: string, enabled: boolean) {
    if (operation.current) return
    operation.current = true
    setPending(name)
    setError('')
    try {
      await host.request('select', { conversationId, extension: name, enabled })
      refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      refresh()
    } finally {
      operation.current = false
      setPending(null)
    }
  }
  return (
    <details className="tool-usage-capabilities">
      <summary>
        Manage capabilities ({view.extensions.filter((extension) => extension.selected).length}{' '}
        selected)
      </summary>
      <p>
        Changes update this conversation’s selection. In-flight work may retain its captured tools;
        disabling is not cancellation. Tools are controlled by capability, not individually.
      </p>
      {view.extensions.map((extension) => (
        <label key={extension.name} htmlFor={`${controlsId}:${extension.name}`}>
          <Checkbox
            id={`${controlsId}:${extension.name}`}
            checked={extension.selected}
            disabled={pending !== null}
            onChange={(event) => void select(extension.name, event.currentTarget.checked)}
          />
          <span>
            {extension.name} · {extension.tools.length} tools
            {pending === extension.name ? ' · Saving…' : ''}
          </span>
        </label>
      ))}
      {error && <p role="alert">Selection could not be confirmed: {error}</p>}
    </details>
  )
}

function ToolUsage({ host, conversationId }: { host: PluginRendererHost; conversationId: string }) {
  const { view, error, refresh } = useUsage(host, conversationId)
  const [model, setModel] = useState('')
  const filterId = useId()
  const surfaceId = `tool-usage:${conversationId}`
  const summary = view ? inventory(view, model) : null
  const models = view ? [...new Set(view.usage.map((row) => row.model))].sort() : []
  return (
    <RetainedWorkspaceSurface
      id={surfaceId}
      title="Tool usage"
      initialPlacement="main"
      content={
        <div className="tool-usage-content">
          <WorkspaceSurfaceHeader id={surfaceId} title="Tool usage" />
          <div className="tool-usage-body">
            {error && (
              <p role="alert">
                Tool usage unavailable: {error}
                {view && ' · Showing last loaded records.'}
              </p>
            )}
            <div className="tool-usage-toolbar">
              <label htmlFor={filterId}>Model</label>
              <Select
                id={filterId}
                value={model}
                onChange={(event) => setModel(event.currentTarget.value)}
              >
                <option value="">All recorded models</option>
                {models.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </Select>
              <Button onClick={refresh}>Refresh</Button>
            </div>
            {view && summary ? (
              <>
                <p className="tool-usage-summary">
                  <strong>{summary.enabled.size} enabled</strong>
                  <span>{summary.used} called</span>
                  <span>{summary.enabled.size - summary.used} with no recorded calls</span>
                </p>
                <p className="tool-usage-scope">
                  This conversation’s retained native tool tasks, including nested Code / Notebook
                  calls made through Durable.{' '}
                  {model ? `Filtered to ${model}.` : 'All recorded models.'} Current selection is
                  not historical availability. Other conversations and inherited fork history are
                  excluded.
                </p>
                {view.unattributed > 0 && (
                  <p role="status">
                    {view.unattributed} tasks could not be matched to a tool and are excluded from
                    counts. Some apparent unused tools may therefore have been called.
                  </p>
                )}
                <ToolTable view={view} model={model} />
                <details className="tool-usage-coverage">
                  <summary>What these numbers cover</summary>
                  <p>
                    Calls count admitted native tasks, including blocked, invalid or unavailable
                    calls—not proven executions or replays. Zero means no retained task found, not
                    that a tool is useless. Calls outside Durable’s tool execution API are not
                    visible. Native pi.tool nested results retire with their caller and are shown as
                    unknown, never assumed successful. Success and error count retained model-facing
                    results and Code / Notebook / Worker Code nested task results. Missing persisted
                    model provenance appears as Unknown model; choosing a specific model excludes
                    those calls, so filtered zeros do not prove that model never called a tool.
                    Interrupted / faulted is a separate task outcome. Reads may span commits during
                    active work; refresh after it settles.
                  </p>
                  <p>Loaded {new Date(view.observedAt).toLocaleString()}.</p>
                </details>
                <Capabilities
                  host={host}
                  conversationId={conversationId}
                  view={view}
                  refresh={refresh}
                />
              </>
            ) : (
              !error && <p role="status">Loading tool inventory and retained calls…</p>
            )}
          </div>
        </div>
      }
    />
  )
}

function ConversationContent(props: { host: PluginRendererHost; conversationId: string }) {
  if (!props.host.enabled) return null
  return <ToolUsage key={props.conversationId} {...props} />
}
export default { ConversationContent } satisfies PluginRendererContribution
