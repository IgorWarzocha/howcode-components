import { composerPopoverInputClass } from '@howaboua/howcode-sdk/ui/classes'
import { useEffect, useId, useRef } from 'react'
import type { GitCommitState } from './useGitCommitState.js'

/** A commit-only field; review instructions belong in the host Composer. */
export function GitCommitMessage({
  message,
  action,
  onLayoutChange,
}: {
  message: GitCommitState['message']
  action: GitCommitState['primaryAction']
  onLayoutChange: () => void
}) {
  const messageId = useId()
  const disclosureRef = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (action.previewPending && disclosureRef.current) disclosureRef.current.open = true
  }, [action.previewPending])
  return (
    <details
      ref={disclosureRef}
      className="git-commit-message min-w-0 flex-1"
      onToggle={onLayoutChange}
    >
      <summary
        id={messageId}
        className="cursor-pointer rounded-md px-2 py-1 text-xs text-[color:var(--muted)]"
      >
        Commit message
      </summary>
      <div className="py-2">
        <textarea
          aria-labelledby={messageId}
          className={composerPopoverInputClass}
          rows={2}
          value={message.value}
          disabled={action.running}
          onChange={(event) => message.onChange(event.target.value)}
          placeholder="Leave blank to generate a commit message"
        />
      </div>
    </details>
  )
}
