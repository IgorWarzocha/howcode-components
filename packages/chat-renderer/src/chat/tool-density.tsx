import { Select } from '@howaboua/howcode-sdk/ui/controls'
import { useId, useSyncExternalStore } from 'react'

export type ToolDensity = 'compact' | 'balanced' | 'detailed'
const storageKey = 'howcode.chat.tool-density'
const changeEvent = 'howcode:chat-tool-density-changed'
let unsavedDensity: ToolDensity | undefined

function isToolDensity(value: string | null): value is ToolDensity {
  return value === 'compact' || value === 'balanced' || value === 'detailed'
}

function readDensity(): ToolDensity {
  if (unsavedDensity) return unsavedDensity
  try {
    const saved = window.localStorage.getItem(storageKey)
    return isToolDensity(saved) ? saved : 'compact'
  } catch {
    return 'compact'
  }
}

function subscribeDensity(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== storageKey && event.key !== null) return
    unsavedDensity = undefined
    listener()
  }
  window.addEventListener(changeEvent, listener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(changeEvent, listener)
    window.removeEventListener('storage', onStorage)
  }
}

function defaultDensity(): ToolDensity {
  return 'compact'
}

export function useToolDensity() {
  const density = useSyncExternalStore(subscribeDensity, readDensity, defaultDensity)
  const storageError = useSyncExternalStore(
    subscribeDensity,
    () => unsavedDensity !== undefined,
    () => false,
  )

  const changeDensity = (next: ToolDensity) => {
    try {
      window.localStorage.setItem(storageKey, next)
      unsavedDensity = undefined
    } catch {
      unsavedDensity = next
    }
    window.dispatchEvent(new Event(changeEvent))
  }

  return { density, changeDensity, storageError }
}

export function ChatRendererSettings() {
  const { density, changeDensity, storageError } = useToolDensity()
  const selectId = useId()
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={selectId}>Tool detail</label>
        <Select
          id={selectId}
          value={density}
          onChange={(event) => {
            if (isToolDensity(event.target.value)) changeDensity(event.target.value)
          }}
        >
          <option value="compact">Compact</option>
          <option value="balanced">Balanced</option>
          <option value="detailed">Detailed</option>
        </Select>
      </div>
      <p className="m-0 text-[color:var(--muted)]">
        Default visibility for tool activity. Full results remain available.
      </p>
      {storageError ? (
        <span role="status">Preference applies in this browser, but could not be saved.</span>
      ) : null}
    </div>
  )
}
