import { NavButton } from '@howaboua/howcode-sdk/common/nav-button'
import type { PluginConversation, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button } from '@howaboua/howcode-sdk/ui/controls'
import { type ReactNode, useState } from 'react'
import { BotDialog } from './bot-dialog.js'
import { decodeConversation } from './contracts.js'
import { decodeResident, type Resident, type ResidentSetupInput } from './resident-contracts.js'
import { ResidentIdentity, ResidentSetup } from './resident-identity.js'
import { useResident } from './resident-state.js'

const residentStatus = {
  ready: 'Ready',
  working: 'Working… Finish or stop the current turn before starting a new conversation.',
  unavailable: 'Conversation status unavailable. See the details below.',
}

function SetupProgress({ resident }: { resident: Resident }) {
  const setup = resident.setup
  if (!setup) return null
  return (
    <div className="bots-setup-progress" role="status">
      <p>
        Launch:{' '}
        {setup.launchStatus === 'complete'
          ? 'verified'
          : setup.launchStatus === 'blocked'
            ? 'blocked'
            : 'not yet verified'}
        .
      </p>
      <p>
        Initiative:{' '}
        {setup.initiativeStatus === 'complete'
          ? 'configured'
          : setup.initiativeStatus === 'blocked'
            ? 'blocked'
            : 'not yet configured'}
        .
      </p>
      {setup.blocker && <p>{setup.blocker}</p>}
      {(setup.launchStatus !== 'complete' || setup.initiativeStatus !== 'complete') && (
        <p>Continue setup in conversation. These choices are not all operational yet.</p>
      )}
    </div>
  )
}

function ResidentFeedback({ model }: { model: ReturnType<typeof useResident> }) {
  return (
    <>
      {model.view?.warnings.map((warning) => (
        <p className="bots-resident-warning" key={warning}>
          {warning}
        </p>
      ))}
      {model.error && (
        <div className="bots-resident-failure">
          <p role="alert">{model.error}</p>
          <Button disabled={model.pending} onClick={() => void model.refresh()}>
            Refresh
          </Button>
        </div>
      )}
    </>
  )
}

export function ResidentFirstRun({
  host,
  modelAccess,
  onOpenConversation,
}: {
  host: PluginRendererHost
  modelAccess: ReactNode
  onOpenConversation: (conversation: PluginConversation) => void
}) {
  const model = useResident(host)
  const { view, pending } = model
  async function setup(input: ResidentSetupInput) {
    const conversation = await model.setupAndOpen(input)
    if (conversation) onOpenConversation(conversation)
  }
  return (
    <div className="bots-first-run">
      <section className="bots-first-run-content" aria-labelledby="bots-first-run-heading">
        <h1 id="bots-first-run-heading">
          {view?.resident
            ? view.setupRequired
              ? view.resident.homeWorkspaceId
                ? 'Finish preparing your assistant'
                : 'Choose your assistant’s home'
              : `Continue with ${view.resident.name}`
            : 'Meet your assistant'}
        </h1>
        {view ? (
          view.setupRequired ? (
            <>
              {!view.resident && (
                <details
                  className="bots-setup-access"
                  open={view.setupModels.available.length === 0}
                >
                  <summary>Connect an AI service</summary>
                  {modelAccess}
                </details>
              )}
              <ResidentSetup
                view={view}
                pending={pending}
                onSave={setup}
                onRefreshModels={() => void model.refresh()}
              />
            </>
          ) : view.resident ? (
            <>
              <SetupProgress resident={view.resident} />
              <Button
                disabled={pending || !view.current}
                onClick={() =>
                  void model
                    .perform('resident-open', {}, decodeConversation)
                    .then((conversation) => {
                      if (conversation) onOpenConversation(conversation)
                    })
                }
              >
                Open conversation
              </Button>
            </>
          ) : null
        ) : (
          !model.error && <p role="status">Loading assistant…</p>
        )}
        <ResidentFeedback model={model} />
      </section>
    </div>
  )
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
  const { view, error, pending, perform } = model
  const resident = view?.resident ?? null
  async function save(
    identity: { name: string; instructions: string },
    extensions: string[],
    revision?: number,
  ) {
    if (!resident) return
    const saved = await perform(
      'resident-edit',
      { revision, patch: identity, extensions },
      decodeResident,
    )
    if (saved) onClose()
  }
  async function setup(input: ResidentSetupInput) {
    const conversation = await model.setupAndOpen(input)
    if (conversation) {
      onClose()
      onOpenConversation(conversation)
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
          {view.setupRequired ? (
            <>
              {!resident && view.setupModels.available.length === 0 && (
                <p>
                  Connect an AI service on the <a href="/">start page</a>, then choose your
                  assistant’s model.
                </p>
              )}
              <ResidentSetup
                view={view}
                pending={pending}
                onSave={setup}
                onCancel={onClose}
                onRefreshModels={() => void model.refresh()}
              />
            </>
          ) : (
            resident && (
              <ResidentIdentity
                resident={resident}
                availableExtensions={view.availableExtensions}
                pending={pending}
                onSave={save}
                onCancel={onClose}
              />
            )
          )}
          {resident && (
            <div className="bots-lifecycle">
              <SetupProgress resident={resident} />
              <p className="bots-status" role="status">
                {residentStatus[view.status]}
              </p>
              <div className="bots-controls">
                <Button disabled={pending || !view.current} onClick={() => void open()}>
                  Open conversation
                </Button>
                <Button
                  disabled={pending || view.busy || view.setupRequired}
                  onClick={() => void newConversation()}
                >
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
        </>
      ) : (
        !error && <p role="status">Loading assistant…</p>
      )}
      <ResidentFeedback model={model} />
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
            if (resident && !model.view?.setupRequired) {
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
          title={
            model.view?.setupRequired
              ? resident
                ? 'Choose assistant home'
                : 'Set up assistant'
              : 'Manage assistant'
          }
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
