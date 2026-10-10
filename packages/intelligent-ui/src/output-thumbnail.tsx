import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useEffect, useState } from 'react'
import { decodeDocument } from './document-codec.js'
import { previewHtml, protectedPreviewHtml } from './preview.js'

/** A read-only, opaque preview. Author content never receives host origin or input. */
export function OutputThumbnail({ host, id }: { host: PluginRendererHost; id: string }) {
  const [preview, setPreview] = useState<{ html: string; name: string } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    let ticket = 0
    const refresh = () => {
      const current = ++ticket
      void host
        .request<unknown>('read', { id })
        .then((value) => {
          const document = value === null ? null : decodeDocument(value, id)
          if (cancelled || current !== ticket) return
          if (!document?.working) {
            setPreview(null)
            setError('Preview unavailable')
            return
          }
          setPreview({
            html: protectedPreviewHtml(
              previewHtml(document.working.source, document.working.theme),
            ),
            name: document.name,
          })
          setError('')
        })
        .catch((failure: unknown) => {
          if (!cancelled && current === ticket)
            setError(failure instanceof Error ? failure.message : String(failure))
        })
    }
    refresh()
    const unsubscribe = host.subscribe((event) => {
      if (event && typeof event === 'object' && 'id' in event && event.id === id) refresh()
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [host, id])
  if (error) return <span>{error}</span>
  return preview ? (
    <iframe
      title={`Preview of ${preview.name}`}
      srcDoc={preview.html}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      tabIndex={-1}
      loading="lazy"
      style={{
        width: 800,
        height: 480,
        border: 0,
        transform: 'scale(0.35)',
        transformOrigin: 'top left',
        pointerEvents: 'none',
      }}
    />
  ) : (
    <span>Loading preview…</span>
  )
}
