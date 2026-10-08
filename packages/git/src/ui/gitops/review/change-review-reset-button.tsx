import { Tooltip } from '@howaboua/howcode-sdk/common/tooltip'
import { compactIconButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { RotateCcw } from 'lucide-react'

export function ChangeReviewResetButton({ onReset }: { onReset: () => void }) {
  return (
    <Tooltip content="Reset reviewed changes">
      <button
        type="button"
        className={compactIconButtonClass}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onReset()
        }}
        aria-label="Reset reviewed changes"
      >
        <RotateCcw size={13} />
      </button>
    </Tooltip>
  )
}
