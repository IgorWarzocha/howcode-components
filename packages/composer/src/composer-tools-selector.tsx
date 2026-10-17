import { useState } from 'react'

export function ComposerToolsSelector({
  availableExtensions,
  selectedExtensions,
  disabled,
  onSelect,
}: {
  availableExtensions: { name: string; tools: string[] }[]
  selectedExtensions: string[]
  disabled: boolean
  onSelect: (extensions: string[]) => Promise<boolean>
}) {
  const [pending, setPending] = useState(false)
  if (availableExtensions.length === 0) return null
  return (
    <details className="relative">
      <summary className="cursor-pointer text-xs">Tools ({selectedExtensions.length})</summary>
      <fieldset
        className="absolute bottom-full z-20 mb-2 max-h-64 min-w-56 overflow-auto rounded-md border border-[color:var(--border)] bg-[color:var(--panel)] p-2"
        disabled={disabled || pending}
      >
        <legend className="sr-only">Tools</legend>
        {availableExtensions.map((extension) => {
          const selected = selectedExtensions.includes(extension.name)
          const conflicts = selected
            ? []
            : availableExtensions.filter(
                (other) =>
                  selectedExtensions.includes(other.name) &&
                  other.tools.some((tool) => extension.tools.includes(tool)),
              )
          return (
            <label key={extension.name} className="flex items-start gap-2 p-1 text-xs">
              <input
                type="checkbox"
                checked={selected}
                disabled={conflicts.length > 0}
                onChange={async (event) => {
                  const next = event.target.checked
                    ? [...selectedExtensions, extension.name]
                    : selectedExtensions.filter((name) => name !== extension.name)
                  setPending(true)
                  try {
                    await onSelect(next)
                  } finally {
                    setPending(false)
                  }
                }}
              />
              <span>
                {extension.name}
                {extension.tools.length > 0 ? (
                  <span className="block opacity-60">{extension.tools.join(', ')}</span>
                ) : null}
                {conflicts.length > 0 ? (
                  <span className="block opacity-60">
                    Shares tools with {conflicts.map((other) => other.name).join(', ')}. Deselect
                    those first.
                  </span>
                ) : null}
              </span>
            </label>
          )
        })}
      </fieldset>
    </details>
  )
}
