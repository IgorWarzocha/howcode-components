import { NavButton } from '@howaboua/howcode-sdk/common/nav-button'
import type { PluginConversation, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button } from '@howaboua/howcode-sdk/ui/controls'
import { useState } from 'react'
import { BotDialog } from './bot-dialog.js'
import { decodeConversation } from './contracts.js'
import { decodeResident } from './resident-contracts.js'
import { ResidentIdentity } from './resident-identity.js'
import { useResident } from './resident-state.js'

const residentStatus = {
  ready: 'Ready',
  working: 'Working… Finish or stop the current turn before starting a new conversation.',
  unavailable: 'Conversation status unavailable. See the details below.',
}

function ConversationHistory({
  history,
  pending,
  onOpen,
}: {
  history: PluginConversation[]
  pending: boolean
  onOpen: (id: string) => Promise<void>
}) {
  if (history.length === 0) return null
  return (
    <details className="bots-resident-history">
      <summary>Previous conversations</summary>
      <ul>
        {history.map((conversation) => (
          <li key={conversation.id}>
            <Button
              variant="ghost"
              disabled={pending}
              title={conversation.id}
              onClick={() => void onOpen(conversation.id)}
            >
              Conversation {conversation.id}
            </Button>
          </li>
        ))}
      </ul>
    </details>
  )
}

function ResidentManagement({
  model,
  onOpenConversation,
  onClose,
}: {
  model: ReturnType<typeof useResident>
  onOpenConversation: (conversation: PluginConversation) => void
  onClose: () => void
}) {
  const { view, error, pending, perform, refresh } = model
  const resident = view?.resident ?? null
  async function save(
    identity: { name: string; instructions: string },
    extensions: string[],
    revision?: number,
  ) {
    const saved = await perform(
      resident ? 'resident-edit' : 'resident-setup',
      resident ? { revision, patch: identity, extensions } : { ...identity, extensions },
      decodeResident,
    )
    if (saved) {
      if (resident) {
        onClose()
      } else {
        await open(saved.currentConversationId)
      }
    }
  }
  async function open(conversationId?: string) {
    const conversation = await perform('resident-open', { conversationId }, decodeConversation)
    if (conversation) {
      onClose()
      onOpenConversation(conversation)
    }
  }
  async function newConversation() {
    if (!resident) return
    const conversation = await perform(
      'resident-new',
      { revision: resident.revision },
      decodeConversation,
    )
    if (conversation) {
      onClose()
      onOpenConversation(conversation)
    }
  }
  return (
    <>
      {view ? (
        <>
          <ResidentIdentity
            key={resident ? 'edit' : 'setup'}
            resident={resident}
            availableExtensions={view.availableExtensions}
            pending={pending}
            onSave={save}
            onCancel={onClose}
          />
          {resident && (
            <div className="bots-lifecycle">
              <p className="bots-status" role="status">
                {residentStatus[view.status]}
              </p>
              <div className="bots-controls">
                <Button disabled={pending || !view.current} onClick={() => void open()}>
                  Open conversation
                </Button>
                <Button disabled={pending || view.busy} onClick={() => void newConversation()}>
                  New conversation
                </Button>
              </div>
              <ConversationHistory
                history={view.history.filter(
                  (conversation) => conversation.id !== resident.currentConversationId,
                )}
                pending={pending}
                onOpen={open}
              />
            </div>
          )}
          {view.warnings.map((warning) => (
            <p className="bots-resident-warning" key={warning}>
              {warning}
            </p>
          ))}
        </>
      ) : (
        !error && <p role="status">Loading assistant…</p>
      )}
      {error && (
        <div className="bots-resident-failure">
          <p role="alert">{error}</p>
          <Button disabled={pending} onClick={() => void refresh()}>
            Refresh
          </Button>
        </div>
      )}
      {!view && (
        <Button onClick={onClose} disabled={pending}>
          Close
        </Button>
      )}
    </>
  )
}

export function ResidentNavigation({
  host,
  conversationId,
  onOpenConversation,
}: {
  host: PluginRendererHost
  conversationId: string | null
  onOpenConversation: (conversation: PluginConversation) => void
}) {
  const model = useResident(host)
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null)
  const resident = model.view?.resident
  return (
    <>
      <div className="bots-resident-shortcut">
        <NavButton
          icon={<span aria-hidden="true">🤖</span>}
          label={resident?.name ?? 'Assistant'}
          active={Boolean(resident && resident.currentConversationId === conversationId)}
          disabled={model.pending}
          onClick={(event) => {
            if (resident) {
              void model.perform('resident-open', {}, decodeConversation).then((conversation) => {
                if (conversation) onOpenConversation(conversation)
              })
            } else {
              setTrigger(event.currentTarget)
            }
          }}
        />
        {resident && (
          <Button
            variant="ghost"
            className="bots-resident-manage"
            aria-label="Manage assistant"
            title="Manage assistant"
            aria-haspopup="dialog"
            disabled={model.pending}
            onClick={(event) => setTrigger(event.currentTarget)}
          >
            <span aria-hidden="true">⋯</span>
          </Button>
        )}
      </div>
      {model.error && !trigger && (
        <p className="bots-error" role="alert">
          {model.error}
        </p>
      )}
      {trigger && (
        <BotDialog
          title={resident ? 'Manage assistant' : 'Set up assistant'}
          busy={model.pending}
          returnFocus={trigger}
          onClose={() => setTrigger(null)}
        >
          <ResidentManagement
            model={model}
            onOpenConversation={onOpenConversation}
            onClose={() => setTrigger(null)}
          />
        </BotDialog>
      )}
    </>
  )
}
