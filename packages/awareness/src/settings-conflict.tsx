import { Button } from '@howaboua/howcode-sdk/ui/controls'

export function Conflict({ onReload, onKeep }: { onReload: () => void; onKeep: () => void }) {
  return (
    <div className="awareness-conflict" role="status">
      <p>
        Saved values changed. Your draft is preserved. Reload saved values or keep your edits before
        saving.
      </p>
      <div className="awareness-actions">
        <Button onClick={onReload}>Reload saved values</Button>
        <Button onClick={onKeep}>Keep my edits</Button>
      </div>
    </div>
  )
}
