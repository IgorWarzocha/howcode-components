import { NavButton } from '@howaboua/howcode-sdk/common/nav-button'
import type { PluginConversation, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { usePublishSidebarConversationShortcut } from '@howaboua/howcode-sdk/sidebar-renderer'
import { Button } from '@howaboua/howcode-sdk/ui/controls'
import { Bot } from 'lucide-react'
import { useState } from 'react'
import { BotDialog } from './bot-dialog.js'
import { decodeConversation } from './contracts.js'
import { decodeResident, type ResidentSetupInput } from './resident-contracts.js'
import { ResidentCreation, ResidentIdentity } from './resident-identity.js'
import { useResident } from './resident-state.js'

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
  async function create(input: ResidentSetupInput) {
    const conversation = await model.createAndOpen(input)
    if (conversation) {
      onClose()
      onOpenConversation(conversation)
    }
  }
  return (
    <>
      {view ? (
        view.creationRequired ? (
          <>
            {!resident && view.setupModels.available.length === 0 && (
              <p>
                Connect an AI service in <a href="/settings">Settings</a>, then choose your
                assistant’s model.
              </p>
            )}
            <ResidentCreation
              view={view}
              pending={pending}
              onSave={create}
              onCancel={onClose}
              onRefreshModels={() => void model.refresh()}
            />
          </>
        ) : (
          resident && (
            <ResidentIdentity
              resident={resident}
              homeDirectory={view.homeDirectory}
              availableExtensions={view.availableExtensions}
              pending={pending}
              onSave={save}
              onCancel={onClose}
            />
          )
        )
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
  usePublishSidebarConversationShortcut(model.view?.current?.id ?? null)
  return (
    <>
      <div className="bots-resident-shortcut">
        <NavButton
          icon={<Bot size={16} aria-hidden="true" />}
          label={resident?.name ?? 'Assistant'}
          active={Boolean(resident && resident.currentConversationId === conversationId)}
          disabled={model.pending}
          onClick={(event) => {
            if (model.view?.current && resident?.setup?.conversationPrepared !== false) {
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
            model.view?.creationRequired
              ? resident
                ? resident.homeWorkspaceId
                  ? 'Finish creating assistant'
                  : 'Choose assistant home'
                : 'Create assistant'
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
