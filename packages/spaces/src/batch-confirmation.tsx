import { Button } from '@howaboua/howcode-sdk/ui/controls'
import { useEffect, useRef } from 'react'

export function BatchConfirmation({
  operation,
  count,
  onClose,
  onConfirm,
}: {
  operation: 'remove' | 'keepLatest'
  count: number
  onClose: () => void
  onConfirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="spaces-confirm"
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }}
    >
      <h2>
        {operation === 'remove'
          ? `Delete ${count} outputs?`
          : `Keep only the latest revision of ${count} outputs?`}
      </h2>
      <p>
        {operation === 'remove'
          ? 'This permanently deletes source files and all revisions through their producers.'
          : 'This permanently deletes older source revisions. If the latest revision failed validation, its older working preview is also removed.'}{' '}
        Conversations and tool history are kept. Active drafts cannot be removed or pruned.
      </p>
      <div className="spaces-toolbar">
        <Button type="button" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" onClick={onConfirm}>
          {operation === 'remove' ? 'Permanently delete' : 'Permanently prune'}
        </Button>
      </div>
    </dialog>
  )
}
