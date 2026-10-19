import type { ComposerActionContext } from '@howaboua/howcode-sdk/composer-renderer'
import type {
  PluginConversation,
  PluginRendererContribution,
  PluginRendererHost,
} from '@howaboua/howcode-sdk/plugins'
import { Button, Field, Input } from '@howaboua/howcode-sdk/ui/controls'
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { BotControls } from './bot-controls.js'
import { useBot } from './bot-state.js'
import { type Bot, decodeBot, decodeConversation, object, string } from './contracts.js'
import { ResidentSidebar } from './resident-ui.js'
import './bots.css'

function IdentityForm({
  bot,
  busy,
  onSave,
  onCancel,
}: {
  bot: Bot | null
  busy: boolean
  onSave: (
    identity: { name: string; instructions: string; avatar: string },
    revision: number | undefined,
  ) => Promise<void>
  onCancel: () => void
}) {
  const id = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    nameInput.current?.focus()
  }, [])
  const [name, setName] = useState(bot?.name ?? '')
  const [instructions, setInstructions] = useState(bot?.instructions ?? '')
  const [avatar, setAvatar] = useState(bot?.avatar ?? '')
  const [original, setOriginal] = useState(bot)
  const identityChanged = Boolean(
    bot &&
      original &&
      (bot.name !== original.name ||
        bot.avatar !== original.avatar ||
        bot.instructions !== original.instructions),
  )
  const revision =
    bot &&
    original &&
    bot.name === original.name &&
    bot.avatar === original.avatar &&
    bot.instructions === original.instructions
      ? bot.revision
      : original?.revision
  return (
    <form
      className="bots-identity"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave({ name, instructions, avatar }, revision)
      }}
    >
      <Field htmlFor={`${id}-name`}>
        Name
        <Input
          ref={nameInput}
          id={`${id}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          disabled={busy}
        />
      </Field>
      <Field htmlFor={`${id}-avatar`}>
        Avatar
        <Input
          id={`${id}-avatar`}
          value={avatar}
          onChange={(event) => setAvatar(event.target.value)}
          placeholder="Emoji or short text"
          disabled={busy}
        />
      </Field>
      <Field htmlFor={`${id}-instructions`}>
        Instructions
        <textarea
          className="hc-input"
          id={`${id}-instructions`}
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          rows={4}
          disabled={busy}
        />
      </Field>
      {identityChanged && bot && (
        <div>
          <p role="status">
            The bot’s identity changed while you were editing. Reload it or keep your edits before
            saving.
          </p>
          <div className="bots-controls">
            <Button
              disabled={busy}
              onClick={() => {
                setName(bot.name)
                setAvatar(bot.avatar)
                setInstructions(bot.instructions)
                setOriginal(bot)
              }}
            >
              Reload identity
            </Button>
            <Button disabled={busy} onClick={() => setOriginal(bot)}>
              Keep my edits
            </Button>
          </div>
        </div>
      )}
      <div className="bots-controls">
        <Button type="submit" disabled={busy || identityChanged || !name.trim()}>
          {bot ? 'Save' : 'Add bot'}
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

type WorkspaceTarget = {
  workspaceId: string
  onOpenConversation: (conversation: PluginConversation) => void
}
type ManagementTarget = WorkspaceTarget & { returnFocus: HTMLButtonElement | undefined }
const ManagementContext = createContext<((target: ManagementTarget) => void) | null>(null)

function Provider({ host, children }: { host: PluginRendererHost; children: ReactNode }) {
  const [target, setTarget] = useState<ManagementTarget | null>(null)
  return (
    <ManagementContext value={setTarget}>
      {children}
      {target && (
        <ManagementDialog
          key={target.workspaceId}
          host={host}
          {...target}
          onClose={() => setTarget(null)}
        />
      )}
    </ManagementContext>
  )
}

function ManagementDialog({
  host,
  workspaceId,
  onOpenConversation,
  returnFocus,
  onClose,
}: ManagementTarget & {
  host: PluginRendererHost
  onClose: () => void
}) {
  const { view, error, busy, perform } = useBot(host, { workspaceId })
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const bot = view?.bot ?? null
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => {
      element?.close()
      if (returnFocus?.isConnected) returnFocus.focus()
    }
  }, [returnFocus])
  async function save(
    identity: { name: string; instructions: string; avatar: string },
    revision: number | undefined,
  ) {
    const result = await perform(
      bot ? 'edit' : 'create',
      bot ? { workspaceId, revision, patch: identity } : { workspaceId, ...identity },
      decodeBot,
    )
    if (result) onClose()
  }
  async function replaceMain() {
    if (!bot) return
    const conversation = await perform(
      'main',
      { workspaceId, replace: true, revision: bot.revision },
      decodeConversation,
    )
    if (conversation) {
      onClose()
      onOpenConversation(conversation)
    }
  }
  return (
    <dialog
      ref={dialog}
      className="bots-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        if (!busy) onClose()
      }}
    >
      <h2 id={titleId}>{bot ? 'Manage bot' : 'Add bot'}</h2>
      {view ? (
        <>
          <IdentityForm
            key={bot ? 'edit' : 'create'}
            bot={bot}
            busy={busy}
            onSave={save}
            onCancel={onClose}
          />
          {bot && (
            <div className="bots-lifecycle">
              <BotControls
                bot={bot}
                busy={busy}
                onReplaceMain={replaceMain}
                onLifecycle={async (action) => {
                  const result = await perform(
                    'lifecycle',
                    { workspaceId, revision: bot.revision, action },
                    decodeBot,
                  )
                  if (result && action === 'remove') onClose()
                  return Boolean(result)
                }}
              />
            </div>
          )}
        </>
      ) : (
        <p>Loading bot…</p>
      )}
      {error && <p role="alert">{error}</p>}
      {!view && (
        <Button onClick={onClose} disabled={busy}>
          Close
        </Button>
      )}
    </dialog>
  )
}

function WorkspaceActions({
  host,
  workspaceId,
  onClose,
  onOpenConversation,
}: WorkspaceTarget & {
  host: PluginRendererHost
  onClose: () => void
}) {
  const { view, error } = useBot(host, { workspaceId })
  const openManagement = useContext(ManagementContext)
  return (
    <>
      <button
        type="button"
        role="menuitem"
        className="sidebar-project-menu-item"
        disabled={!(view && openManagement)}
        onClick={(event) => {
          const menuId = event.currentTarget.closest('[role="menu"]')?.id
          const returnFocus = Array.from(
            document.querySelectorAll<HTMLButtonElement>('button[aria-controls]'),
          ).find((button) => button.getAttribute('aria-controls') === menuId)
          openManagement?.({ workspaceId, onOpenConversation, returnFocus })
          onClose()
        }}
      >
        <span className="sidebar-project-menu-item__icon" aria-hidden="true">
          🤖
        </span>
        <span className="truncate text-left">{view?.bot ? 'Manage bot' : 'Add bot'}</span>
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  )
}

function WorkspaceSidebarContent({
  host,
  workspaceId,
  onOpenConversation,
}: WorkspaceTarget & {
  host: PluginRendererHost
}) {
  const { view, error, busy, perform } = useBot(host, { workspaceId })
  const bot = view?.bot
  if (!bot)
    return error ? (
      <p className="bots-error" role="alert">
        {error}
      </p>
    ) : null
  return (
    <div className="bots-sidebar">
      <Button
        variant="ghost"
        className="bots-main-shortcut"
        title="Open bot’s main chat"
        disabled={busy}
        onClick={() => {
          void perform('main', { workspaceId }, decodeConversation).then((conversation) => {
            if (conversation) onOpenConversation(conversation)
          })
        }}
      >
        <span aria-hidden="true">{bot.avatar || '🤖'}</span>
        <span className="bots-name">{bot.name}</span>
        {!bot.active && <span className="bots-inactive">Inactive</span>}
        <span className="bots-main-label">Main chat</span>
      </Button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

function ConversationActionsContent({
  host,
  conversationId,
}: {
  host: PluginRendererHost
  conversationId: string
}) {
  const { view, error, busy, perform } = useBot(host, { conversationId })
  const [done, setDone] = useState(false)
  if (!view?.bot || view.isMain) return error ? <span role="alert">{error}</span> : null
  return (
    <span className="bots-actions">
      <Button
        disabled={busy || !view.bot.active}
        title="Compact this conversation and add its context to the bot’s main chat without starting a turn"
        onClick={() => {
          setDone(false)
          void perform('memorise', { conversationId }, (value) => ({
            mainConversationId: string(object(value).mainConversationId, 'main conversation'),
          })).then((result) => setDone(Boolean(result)))
        }}
      >
        {busy ? 'Memorising…' : '🧠 Memorise'}
      </Button>
      {done && <span role="status">Added to main chat</span>}
      {error && <span role="alert">{error}</span>}
    </span>
  )
}
function WorkspaceSidebar(props: Parameters<typeof WorkspaceSidebarContent>[0]) {
  return <WorkspaceSidebarContent key={props.workspaceId} {...props} />
}
function ComposerActions({
  host,
  composer,
}: {
  host: PluginRendererHost
  composer: ComposerActionContext
}) {
  if (!composer.conversationId) return null
  return (
    <ConversationActionsContent
      key={composer.conversationId}
      host={host}
      conversationId={composer.conversationId}
    />
  )
}
export default {
  sidebarView: { label: 'Assistant', Content: ResidentSidebar },
  Provider,
  WorkspaceActions,
  WorkspaceSidebar,
  ComposerActions,
} satisfies PluginRendererContribution
