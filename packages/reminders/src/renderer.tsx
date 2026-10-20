import { copyText } from '@howaboua/howcode-sdk/clipboard'
import type {
  PluginConversation,
  PluginRendererContribution,
  PluginRendererHost,
} from '@howaboua/howcode-sdk/plugins'
import { Button } from '@howaboua/howcode-sdk/ui/controls'
import { Schema } from 'effect'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { decodeView, type ReminderView } from './contracts.js'
import './reminders.css'

type SidebarProps = {
  host: PluginRendererHost
  workspaceId: string
  onOpenConversation: (conversation: PluginConversation) => void
}
type SurfaceProps = Omit<SidebarProps, 'workspaceId'> & { workspaceId: string | null }

function errorMessage(failure: unknown) {
  return failure instanceof Error ? failure.message : String(failure)
}

function useReminders(host: PluginRendererHost, workspaceId: string | null) {
  const [result, setResult] = useState<{
    view: ReturnType<typeof decodeView> | null
    error: string | null
  } | null>(null)
  const request = useRef<{ controller: AbortController; dirty: boolean } | null>(null)
  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const view = decodeView(
          await host.request<unknown>(
            workspaceId === null ? 'attention' : 'view',
            workspaceId === null ? {} : { workspaceId },
          ),
        )
        if (!signal.aborted) setResult({ view, error: null })
      } catch (failure) {
        if (!signal.aborted)
          setResult((previous) => ({
            view: previous?.view ?? null,
            error: errorMessage(failure),
          }))
      }
    },
    [host, workspaceId],
  )
  const refresh = useCallback(async () => {
    if (request.current) {
      request.current.dirty = true
      return
    }
    const current = { controller: new AbortController(), dirty: true }
    request.current = current
    try {
      while (current.dirty && !current.controller.signal.aborted) {
        current.dirty = false
        await load(current.controller.signal)
      }
    } finally {
      if (request.current === current) request.current = null
    }
  }, [load])

  useEffect(() => {
    const unsubscribe = host.subscribe((event) => {
      if (event && typeof event === 'object' && 'type' in event && event.type === 'reminders')
        void refresh()
    })
    const onReturn = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    void refresh()
    return () => {
      unsubscribe()
      window.removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
      request.current?.controller.abort()
      request.current = null
    }
  }, [host, refresh])
  return { result, refresh }
}

type ReminderAction = 'open' | 'acknowledge' | 'cancel' | 'copy'

const decodeConversation = Schema.decodeUnknownSync(
  Schema.Struct({
    id: Schema.String,
    workspaceId: Schema.NullOr(Schema.String),
    directoryId: Schema.String,
  }),
)

async function performAction(
  host: PluginRendererHost,
  reminder: ReminderView,
  action: ReminderAction,
): Promise<PluginConversation | null> {
  if (action === 'copy') {
    if (!reminder.boardThread) throw new Error('This reminder has no Board reference.')
    await copyText(
      JSON.stringify({
        board_id: reminder.boardThread.boardId,
        thread_id: reminder.boardThread.threadId,
      }),
    )
    return null
  }
  const value = await host.request<unknown>(action, {
    workspaceId: reminder.workspaceId,
    id: reminder.id,
  })
  return action === 'open' ? decodeConversation(value) : null
}

function ReminderRow({
  reminder,
  pending,
  disabled,
  onAction,
}: {
  reminder: ReminderView
  pending: ReminderAction | null
  disabled: boolean
  onAction: (action: ReminderAction) => void
}) {
  const textId = useId()

  return (
    <li className="reminders-row" aria-labelledby={textId}>
      <p id={textId} className="reminders-text">
        {reminder.text}
      </p>
      <p className="reminders-due">
        Due{' '}
        <time dateTime={new Date(reminder.dueAt).toISOString()}>
          {new Date(reminder.dueAt).toLocaleString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            timeZoneName: 'short',
          })}
        </time>
      </p>
      {reminder.error && <p role="alert">{reminder.error}</p>}
      <div className="reminders-actions" aria-busy={pending !== null}>
        <Button variant="ghost" disabled={disabled} onClick={() => onAction('open')}>
          {pending === 'open' ? 'Opening chat...' : 'Open chat'}
        </Button>
        {reminder.boardThread && (
          <Button variant="ghost" disabled={disabled} onClick={() => onAction('copy')}>
            {pending === 'copy' ? 'Copying...' : 'Copy Board reference'}
          </Button>
        )}
        {reminder.status === 'delivered' ? (
          <Button disabled={disabled} onClick={() => onAction('acknowledge')}>
            {pending === 'acknowledge' ? 'Acknowledging...' : 'Acknowledge'}
          </Button>
        ) : (
          <Button variant="ghost" disabled={disabled} onClick={() => onAction('cancel')}>
            {pending === 'cancel' ? 'Cancelling...' : 'Cancel reminder'}
          </Button>
        )}
      </div>
    </li>
  )
}

function Reminders(props: SurfaceProps) {
  const { result, refresh } = useReminders(props.host, props.workspaceId)
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const operation = useRef<AbortController | null>(null)
  const [pending, setPending] = useState<{ id: string; action: ReminderAction } | null>(null)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => () => operation.current?.abort(), [])
  const delivered =
    props.workspaceId === null
      ? (result?.view?.reminders.filter(
          (reminder) => reminder.status === 'delivered' && reminder.acknowledgedAt === undefined,
        ) ?? [])
      : []
  const scheduled =
    props.workspaceId === null
      ? []
      : (result?.view?.reminders.filter((reminder) => reminder.status === 'scheduled') ?? [])
  const error = result?.error || result?.view?.error
  function completeAction(action: ReminderAction, conversation: PluginConversation | null) {
    if (conversation) props.onOpenConversation(conversation)
    else {
      const messages = {
        open: '',
        copy: 'Board reference copied.',
        acknowledge: 'Reminder acknowledged.',
        cancel: 'Reminder cancelled.',
      }
      setNotice(messages[action])
      if (action !== 'copy') void refresh()
    }
  }

  async function act(reminder: ReminderView, action: ReminderAction) {
    if (operation.current) return
    const current = new AbortController()
    operation.current = current
    setPending({ id: reminder.id, action })
    setActionError('')
    setNotice('')
    if (action === 'acknowledge' || action === 'cancel') heading.current?.focus()
    try {
      const conversation = await performAction(props.host, reminder, action)
      if (!current.signal.aborted) completeAction(action, conversation)
    } catch (failure) {
      if (!current.signal.aborted) setActionError(errorMessage(failure))
    } finally {
      operation.current = null
      if (!current.signal.aborted) setPending(null)
    }
  }

  if (
    result &&
    !error &&
    !actionError &&
    !pending &&
    !notice &&
    delivered.length === 0 &&
    scheduled.length === 0
  )
    return null

  return (
    <section
      className={`reminders-sidebar${props.workspaceId === null ? ' reminders-attention' : ''}`}
      aria-labelledby={headingId}
      tabIndex={props.workspaceId === null ? 0 : undefined}
    >
      <h3 id={headingId} ref={heading} tabIndex={-1}>
        Reminders
      </h3>
      {!result && <p role="status">Loading reminders...</p>}
      {error && (
        <div className="reminders-error">
          <p role="alert">{error}</p>
          <Button variant="ghost" onClick={() => void refresh()}>
            Retry
          </Button>
        </div>
      )}
      <ul
        aria-label="Reminders needing your attention"
        aria-live="polite"
        aria-relevant="additions"
      >
        {delivered.map((reminder) => (
          <ReminderRow
            key={reminder.id}
            reminder={reminder}
            pending={pending?.id === reminder.id ? pending.action : null}
            disabled={pending !== null}
            onAction={(action) => void act(reminder, action)}
          />
        ))}
      </ul>
      {scheduled.length > 0 && (
        <details className="reminders-scheduled">
          <summary>Scheduled ({scheduled.length})</summary>
          <ul>
            {scheduled.map((reminder) => (
              <ReminderRow
                key={reminder.id}
                reminder={reminder}
                pending={pending?.id === reminder.id ? pending.action : null}
                disabled={pending !== null}
                onAction={(action) => void act(reminder, action)}
              />
            ))}
          </ul>
        </details>
      )}
      {actionError && <p role="alert">{actionError}</p>}
      <p className="reminders-notice" role="status">
        {notice}
      </p>
    </section>
  )
}

function WorkspaceSidebar(props: SidebarProps) {
  return props.host.enabled ? (
    <Reminders key={JSON.stringify([props.workspaceId, props.host.revision])} {...props} />
  ) : null
}

function SidebarActions(props: Omit<SidebarProps, 'workspaceId'>) {
  return props.host.enabled ? (
    <Reminders key={props.host.revision} {...props} workspaceId={null} />
  ) : null
}

export default { WorkspaceSidebar, SidebarActions } satisfies PluginRendererContribution
