import { Checkbox, Select } from '@howaboua/howcode-sdk/ui/controls'
import { useId, useSyncExternalStore } from 'react'

export type ToolDensity = 'compact' | 'balanced' | 'detailed'
const densityKey = 'howcode.chat.tool-density'
const activityKey = 'howcode.chat.describe-tool-activity'
const changeEvent = 'howcode:chat-presentation-settings-changed'
let unsavedDensity: ToolDensity | undefined
let unsavedActivity: boolean | undefined

function isToolDensity(value: string | null): value is ToolDensity {
  return value === 'compact' || value === 'balanced' || value === 'detailed'
}

function readDensity(): ToolDensity {
  if (unsavedDensity) return unsavedDensity
  try {
    const saved = window.localStorage.getItem(densityKey)
    return isToolDensity(saved) ? saved : 'compact'
  } catch {
    return 'compact'
  }
}

function readDescribeActivity() {
  if (unsavedActivity !== undefined) return unsavedActivity
  try {
    return window.localStorage.getItem(activityKey) !== 'false'
  } catch {
    return true
  }
}

function subscribeSettings(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== densityKey && event.key !== activityKey && event.key !== null) return
    if (event.key === densityKey || event.key === null) unsavedDensity = undefined
    if (event.key === activityKey || event.key === null) unsavedActivity = undefined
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

export function useChatPresentationSettings() {
  const density = useSyncExternalStore(subscribeSettings, readDensity, defaultDensity)
  const describeToolActivity = useSyncExternalStore(
    subscribeSettings,
    readDescribeActivity,
    () => true,
  )
  const storageError = useSyncExternalStore(
    subscribeSettings,
    () => unsavedDensity !== undefined || unsavedActivity !== undefined,
    () => false,
  )

  const changeDensity = (next: ToolDensity) => {
    try {
      window.localStorage.setItem(densityKey, next)
      unsavedDensity = undefined
    } catch {
      unsavedDensity = next
    }
    window.dispatchEvent(new Event(changeEvent))
  }

  const changeDescribeToolActivity = (next: boolean) => {
    try {
      window.localStorage.setItem(activityKey, String(next))
      unsavedActivity = undefined
    } catch {
      unsavedActivity = next
    }
    window.dispatchEvent(new Event(changeEvent))
  }

  return { density, changeDensity, describeToolActivity, changeDescribeToolActivity, storageError }
}

export function ChatRendererSettings() {
  const { density, changeDensity, describeToolActivity, changeDescribeToolActivity, storageError } =
    useChatPresentationSettings()
  const selectId = useId()
  const activityId = useId()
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
      <label htmlFor={activityId} className="flex items-center justify-between gap-4">
        Describe tool activity
        <Checkbox
          id={activityId}
          checked={describeToolActivity}
          onChange={(event) => changeDescribeToolActivity(event.target.checked)}
        />
      </label>
      <p className="m-0 text-[color:var(--muted)]">
        Use readable activity labels when tools provide them. Full commands remain in the output.
      </p>
      {storageError ? (
        <span role="status">Preferences apply in this browser, but could not be saved.</span>
      ) : null}
    </div>
  )
}
