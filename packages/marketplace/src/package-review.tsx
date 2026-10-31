import { Button, Checkbox } from '@howaboua/howcode-sdk/ui/controls'
import { useId, useState } from 'react'
import type { PackageReview } from './contracts.js'

export function Review({
  review,
  installed,
  pending,
  approve,
  close,
}: {
  review: PackageReview
  installed: boolean
  pending: boolean
  approve: () => void
  close: () => void
}) {
  const [trusted, setTrusted] = useState(false)
  const trustId = useId()
  return (
    <section
      className="grid gap-3 border-t border-[var(--border)] pt-3"
      aria-label="Package review"
    >
      <h3 className="font-medium break-all">
        {review.name}@{review.version}
      </h3>
      <dl className="grid gap-2">
        <div>
          <dt>Component</dt>
          <dd>{review.kind}</dd>
        </div>
        <div>
          <dt>Declared permissions</dt>
          <dd>{review.permissions.join(', ') || 'None declared'}</dd>
        </div>
        <div>
          <dt>Verified integrity</dt>
          <dd className="break-all font-mono text-xs">{review.integrity}</dd>
        </div>
      </dl>
      <p>Permissions describe this package's declared access. They do not sandbox Node code.</p>
      {review.reasons.length > 0 ? (
        <div>
          <p>This package cannot be enabled here:</p>
          <ul className="list-disc ps-5">
            {review.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      ) : (
        <label htmlFor={trustId} className="flex items-start gap-2">
          <Checkbox
            id={trustId}
            checked={trusted}
            disabled={pending}
            onChange={(event) => setTrusted(event.target.checked)}
          />
          <span>I trust this package and approve its declared permissions.</span>
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || !trusted || review.reasons.length > 0} onClick={approve}>
          {installed ? 'Enable' : 'Install disabled'}
        </Button>
        <Button disabled={pending} onClick={close}>
          Close review
        </Button>
      </div>
    </section>
  )
}
