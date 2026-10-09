import { Check, Copy, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import './copy-reference-button.css'

async function copyReference(reference: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(reference)
  // LAN HTTP previews lack the Clipboard API; keep copying inside the user gesture.
  const active = document.activeElement
  const selection = document.getSelection()
  const ranges = selection
    ? Array.from({ length: selection.rangeCount }, (_, index) =>
        selection.getRangeAt(index).cloneRange(),
      )
    : []
  const input = document.createElement('textarea')
  input.value = reference
  input.readOnly = true
  input.style.cssText = 'position:fixed;left:-9999px;top:0'
  document.body.append(input)
  try {
    input.select()
    if (!document.execCommand('copy')) throw new Error('Clipboard copy unavailable')
  } finally {
    input.remove()
    if (active instanceof HTMLElement) active.focus({ preventScroll: true })
    selection?.removeAllRanges()
    for (const range of ranges) selection?.addRange(range)
  }
}

export function CopyReferenceButton({ reference }: { reference: string }) {
  const [status, setStatus] = useState<'idle' | 'pending' | 'copied' | 'failed'>('idle')
  const pending = useRef(false)
  useEffect(() => {
    if (status !== 'copied' && status !== 'failed') return
    const timer = window.setTimeout(() => setStatus('idle'), 2000)
    return () => window.clearTimeout(timer)
  }, [status])
  const feedback = status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy failed' : ''
  const Icon = status === 'copied' ? Check : status === 'failed' ? TriangleAlert : Copy
  return (
    <span className="intelligent-copy-reference">
      <span role="status" className="intelligent-copy-feedback">
        {feedback}
      </span>
      <button
        type="button"
        aria-label="Copy reference"
        title="Copy reference"
        aria-busy={status === 'pending'}
        onClick={async () => {
          if (pending.current) return
          pending.current = true
          setStatus('pending')
          try {
            await copyReference(reference)
            setStatus('copied')
          } catch {
            setStatus('failed')
          } finally {
            pending.current = false
          }
        }}
      >
        <Icon size={14} aria-hidden="true" />
      </button>
    </span>
  )
}
