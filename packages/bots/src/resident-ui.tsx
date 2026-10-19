import type { PluginConversation, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button } from '@howaboua/howcode-sdk/ui/controls'
import { useId, useRef, useState } from 'react'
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
  const id = useId()
  if (history.length === 0) return null
  return (
    <section className="bots-resident-history" aria-labelledby={id}>
      <h3 id={id}>Previous conversations</h3>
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
    </section>
  )
}

export function ResidentSidebar({
  host,
  onOpenConversation,
}: {
  host: PluginRendererHost
  onOpenConversation: (conversation: PluginConversation) => void
}) {
  const { view, error, pending, perform, refresh } = useResident(host)
  const [editing, setEditing] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const resident = view?.resident ?? null
  function closeEditor() {
    setEditing(false)
    editButton.current?.focus()
  }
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
    if (saved) closeEditor()
  }
  async function open(conversationId?: string) {
    const conversation = await perform('resident-open', { conversationId }, decodeConversation)
    if (conversation) onOpenConversation(conversation)
  }
  async function newConversation() {
    if (!resident) return
    const conversation = await perform(
      'resident-new',
      { revision: resident.revision },
      decodeConversation,
    )
    if (conversation) onOpenConversation(conversation)
  }
  return (
    <section className="bots-resident" aria-label="Assistant">
      {view ? (
        <>
          <header className="bots-resident-heading">
            <h2>{resident?.name ?? 'Set up your assistant'}</h2>
            {resident && (
              <Button
                ref={editButton}
                variant="ghost"
                disabled={pending}
                aria-expanded={editing}
                onClick={() => setEditing(!editing)}
              >
                Edit identity
              </Button>
            )}
          </header>
          {(!resident || editing) && (
            <ResidentIdentity
              key={resident ? 'edit' : 'setup'}
              resident={resident}
              availableExtensions={view.availableExtensions}
              pending={pending}
              onSave={save}
              onCancel={closeEditor}
            />
          )}
          {resident && (
            <>
              <div className="bots-controls">
                <Button disabled={pending || !view.current} onClick={() => void open()}>
                  Open conversation
                </Button>
                <Button disabled={pending || view.busy} onClick={() => void newConversation()}>
                  New conversation
                </Button>
              </div>
              <p className="bots-status" role="status">
                {residentStatus[view.status]}
              </p>
              <ConversationHistory
                history={view.history.filter(
                  (conversation) => conversation.id !== resident.currentConversationId,
                )}
                pending={pending}
                onOpen={open}
              />
            </>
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
    </section>
  )
}
