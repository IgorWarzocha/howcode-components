import { Button } from '@howaboua/howcode-sdk/ui/controls'
import { useState } from 'react'
import type { Bot } from './contracts.js'

export function BotControls({
  bot,
  busy,
  onReplaceMain,
  onLifecycle,
}: {
  bot: Bot
  busy: boolean
  onReplaceMain: () => Promise<void>
  onLifecycle: (action: 'activate' | 'deactivate' | 'remove') => Promise<boolean>
}) {
  const [confirmRemoval, setConfirmRemoval] = useState(false)
  async function change(action: 'activate' | 'deactivate' | 'remove') {
    if (await onLifecycle(action)) setConfirmRemoval(false)
  }
  return (
    <>
      <p className="bots-status">
        {bot.active ? 'Active' : 'Inactive'} — deactivation stops new work; current work can finish.
      </p>
      <div className="bots-controls">
        <Button
          onClick={() => {
            void onReplaceMain()
          }}
          disabled={busy || !bot.active}
        >
          Create replacement main
        </Button>
        <Button
          onClick={() => {
            void change(bot.active ? 'deactivate' : 'activate')
          }}
          disabled={busy}
        >
          {bot.active ? 'Deactivate' : 'Activate'}
        </Button>
        <Button variant="ghost" onClick={() => setConfirmRemoval(true)} disabled={busy}>
          Unregister bot…
        </Button>
      </div>
      {confirmRemoval && (
        <div>
          <p>Unregister this bot? Chats, files and the workspace stay.</p>
          <Button
            onClick={() => {
              void change('remove')
            }}
            disabled={busy}
          >
            Unregister bot
          </Button>
          <Button onClick={() => setConfirmRemoval(false)} disabled={busy}>
            Cancel
          </Button>
        </div>
      )}
    </>
  )
}
