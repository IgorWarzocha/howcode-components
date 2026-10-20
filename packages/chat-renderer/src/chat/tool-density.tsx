import { appTypeMetaClass } from '@howaboua/howcode-sdk/ui/typography-scale'
import { useState } from 'react'

export type ToolDensity = 'compact' | 'balanced' | 'detailed'
const storageKey = 'howcode.chat.tool-density'

function isToolDensity(value: string | null): value is ToolDensity {
  return value === 'compact' || value === 'balanced' || value === 'detailed'
}

export function useToolDensity() {
  const [density, setDensity] = useState<ToolDensity>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey)
      return isToolDensity(saved) ? saved : 'compact'
    } catch {
      return 'compact'
    }
  })
  const [storageError, setStorageError] = useState(false)

  const changeDensity = (next: ToolDensity) => {
    setDensity(next)
    try {
      window.localStorage.setItem(storageKey, next)
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }

  return { density, changeDensity, storageError }
}

export function ToolDensityControl({
  density,
  onChange,
  storageError,
}: {
  density: ToolDensity
  onChange: (density: ToolDensity) => void
  storageError: boolean
}) {
  return (
    <div
      className={`thread-tool-density flex flex-wrap items-center justify-end gap-2 ${appTypeMetaClass}`}
    >
      <label className="flex items-center gap-2 text-[color:var(--muted)]">
        Tool detail
        <select
          value={density}
          onChange={(event) => {
            if (isToolDensity(event.target.value)) onChange(event.target.value)
          }}
          className="rounded border border-[color:var(--border)] bg-[color:var(--panel)] px-2 py-1 text-[color:var(--text)]"
        >
          <option value="compact">Compact</option>
          <option value="balanced">Balanced</option>
          <option value="detailed">Detailed</option>
        </select>
      </label>
      {storageError ? (
        <span role="status">Preference applies here, but could not be saved.</span>
      ) : null}
    </div>
  )
}
