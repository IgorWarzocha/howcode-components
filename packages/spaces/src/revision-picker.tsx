import type { OutputRevision } from '@howaboua/howcode-sdk/outputs'
import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button } from '@howaboua/howcode-sdk/ui/controls'
import { InlineSelect } from '@howaboua/howcode-sdk/ui/inline-select'
import { useId, useRef, useState } from 'react'
import { object, type Target } from './contracts.js'

export function RevisionPicker({
  host,
  target,
  available,
  onOpen,
}: {
  host: PluginRendererHost
  target: Target
  available: boolean
  onOpen: (revision: number) => void
}) {
  const controlId = useId()
  const [revisions, setRevisions] = useState<OutputRevision[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  async function load() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const value = await host.request<unknown>('revisions', target)
      if (!Array.isArray(value)) throw new Error('Invalid revisions response.')
      const received = value.map((item: unknown): OutputRevision => {
        if (
          !object(item) ||
          typeof item.revision !== 'number' ||
          !Number.isSafeInteger(item.revision) ||
          (item.preview !== 'available' && item.preview !== 'unavailable')
        )
          throw new Error('Invalid revision metadata.')
        return { revision: item.revision, preview: item.preview }
      })
      setRevisions(received.sort((a, b) => b.revision - a.revision))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <>
      <Button type="button" disabled={busy || !available} onClick={() => void load()}>
        Version history
      </Button>
      {revisions.length > 0 ? (
        <div className="hc-field">
          Open version{' '}
          <InlineSelect
            id={controlId}
            label="Open version"
            value=""
            onChange={(value) => onOpen(Number(value))}
            options={[
              { value: '', label: 'Choose version', disabled: true },
              ...revisions.map((item) => ({
                value: String(item.revision),
                label: `Version ${item.revision}${item.preview === 'unavailable' ? ': preview unavailable' : ''}`,
                disabled: item.preview === 'unavailable',
              })),
            ]}
          />
        </div>
      ) : null}
      {error ? <span role="alert">{error}</span> : null}
    </>
  )
}
