import { type ReactNode, useEffect, useId, useRef } from 'react'

export function BotDialog({
  title,
  busy,
  returnFocus,
  onClose,
  children,
}: {
  title: string
  busy: boolean
  returnFocus: HTMLButtonElement | undefined
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => {
      element?.close()
      if (returnFocus?.isConnected) returnFocus.focus()
    }
  }, [returnFocus])
  return (
    <dialog
      ref={dialog}
      className="bots-dialog"
      aria-labelledby={titleId}
      onKeyDownCapture={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        if (!busy) onClose()
      }}
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        if (!busy) onClose()
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  )
}
