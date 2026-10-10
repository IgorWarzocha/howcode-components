import { copyText } from '@howaboua/howcode-sdk/clipboard'
import { Check, Copy, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import './copy-reference-button.css'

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
            await copyText(reference)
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
