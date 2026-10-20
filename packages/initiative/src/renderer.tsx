import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button } from '@howaboua/howcode-sdk/ui/controls'
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { useInitiative } from './renderer-state.js'
import { ScopeControls, ScopeStatus, SnoozeCard } from './scope-controls.js'
import { Settings } from './settings.js'
import './initiative.css'

type DialogTarget = { workspaceId: string; returnFocus: HTMLButtonElement | undefined }
const DialogContext = createContext<((target: DialogTarget) => void) | null>(null)
function ScopeDialog({
  host,
  target,
  onClose,
}: {
  host: PluginRendererHost
  target: DialogTarget
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const { view, busy, error, perform, retry } = useInitiative(host, target.workspaceId)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => {
      element?.close()
      target.returnFocus?.focus()
    }
  }, [target.returnFocus])
  const scope = view?.scopes.find((entry) => entry.workspaceId === target.workspaceId)
  return (
    <dialog
      ref={dialog}
      className="initiative-dialog"
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        if (!busy) onClose()
      }}
    >
      <header>
        <h2 id={title}>Workspace initiative</h2>
        <Button disabled={busy} onClick={onClose}>
          Close
        </Button>
      </header>
      {scope && view ? (
        <ScopeControls scope={scope} view={view} busy={busy} perform={perform} />
      ) : (
        <p role="status">{view ? 'Workspace policy is unavailable.' : 'Loading initiative…'}</p>
      )}
      {error && <p role="alert">{error}</p>}
      {!scope && (
        <Button onClick={retry} disabled={busy}>
          Reload
        </Button>
      )}
    </dialog>
  )
}
function Provider({ host, children }: { host: PluginRendererHost; children: ReactNode }) {
  const [target, setTarget] = useState<DialogTarget | null>(null)
  return (
    <DialogContext value={setTarget}>
      {children}
      {target && (
        <ScopeDialog
          key={target.workspaceId}
          host={host}
          target={target}
          onClose={() => setTarget(null)}
        />
      )}
    </DialogContext>
  )
}
function WorkspaceActions({ workspaceId, onClose }: { workspaceId: string; onClose: () => void }) {
  const open = useContext(DialogContext)
  return (
    <button
      type="button"
      role="menuitem"
      className="sidebar-project-menu-item"
      disabled={!open}
      onClick={(event) => {
        const menuId = event.currentTarget.closest('[role="menu"]')?.id
        const returnFocus = Array.from(
          document.querySelectorAll<HTMLButtonElement>('button[aria-controls]'),
        ).find((button) => button.getAttribute('aria-controls') === menuId)
        open?.({ workspaceId, returnFocus })
        onClose()
      }}
    >
      Initiative and snooze…
    </button>
  )
}
function ConversationScope({
  host,
  conversationId,
}: {
  host: PluginRendererHost
  conversationId: string
}) {
  const { view, busy, error, perform, retry } = useInitiative(host, undefined, conversationId)
  return (
    <div className="initiative-conversation">
      {error && (
        <p role="alert">
          {error} <Button onClick={retry}>Reload</Button>
        </p>
      )}
      {view?.scopes.map((scope) => (
        <div key={scope.workspaceId}>
          <ScopeStatus scope={scope} view={view} busy={busy} perform={perform} />
          <SnoozeCard scope={scope} busy={busy} perform={perform} />
        </div>
      ))}
    </div>
  )
}
function ConversationContent(props: { host: PluginRendererHost; conversationId: string }) {
  return <ConversationScope key={props.conversationId} {...props} />
}

export default {
  Provider,
  WorkspaceActions,
  ConversationContent,
  settings: {
    label: 'Initiative',
    description: 'Adaptive timing, snooze and proactive-work controls.',
    Content: Settings,
  },
} satisfies PluginRendererContribution
