import { Button, Field, Select } from '@howaboua/howcode-sdk/ui/controls'
import { useState } from 'react'
import {
  type AwarenessConfig,
  type DiscoveryResult,
  decodeDiscovery,
  object,
  string,
} from './contracts.js'
import type { Configuration } from './settings-state.js'

export function Discovery({
  config,
  pending,
  perform,
}: Configuration & { config: AwarenessConfig }) {
  const [root, setRoot] = useState('')
  const [depth, setDepth] = useState(1)
  const [result, setResult] = useState<{
    root: string
    depth: number
    revision: number
    value: DiscoveryResult
  } | null>(null)
  const [enrolled, setEnrolled] = useState(() => new Map<string, string>())
  const selected = config.roots.find((entry) => entry.path === root)
  const stale =
    result !== null &&
    (result.root !== root || result.depth !== depth || result.revision !== config.revision)
  return (
    <section>
      <h3>Discover workspaces</h3>
      <p className="awareness-help">
        Search only when requested, at most three folder levels deep. Candidates are not enrolled
        automatically.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!selected || selected.policy === 'off-limits') return
          void perform('discover', { root, maxDepth: depth }, decodeDiscovery).then((value) => {
            if (value) {
              setResult({ root, depth, revision: config.revision, value })
              setEnrolled(new Map())
            }
          })
        }}
      >
        <fieldset className="awareness-fields" disabled={Boolean(pending)}>
          <div className="awareness-row">
            <Field>
              Saved root
              <Select
                required
                value={selected ? root : ''}
                onChange={(event) => setRoot(event.target.value)}
              >
                <option value="" disabled>
                  Choose a root
                </option>
                {config.roots.map((entry) => (
                  <option
                    key={entry.path}
                    value={entry.path}
                    disabled={entry.policy === 'off-limits'}
                  >
                    {entry.path} — {entry.policy}
                  </option>
                ))}
              </Select>
            </Field>
            <Field>
              Maximum depth
              <Select value={depth} onChange={(event) => setDepth(Number(event.target.value))}>
                <option value={1}>1 level</option>
                <option value={2}>2 levels</option>
                <option value={3}>3 levels</option>
              </Select>
            </Field>
            <Button type="submit" disabled={!selected || selected.policy === 'off-limits'}>
              {pending === 'discover' ? 'Discovering…' : 'Discover'}
            </Button>
          </div>
        </fieldset>
      </form>
      {config.roots.length === 0 && <p>Add and save a root first.</p>}
      {stale && (
        <p role="status">
          Settings or search options changed. Discover again before enrolling a candidate.
        </p>
      )}
      {result && (
        <div className="awareness-results">
          <p className="awareness-help">
            Results from {result.root}, depth {result.depth}.
          </p>
          {result.value.candidates.length === 0 && (
            <p role="status">No candidates found within this search.</p>
          )}
          {result.value.truncated && (
            <p role="status">Discovery reached its limit. Results are incomplete.</p>
          )}
          {result.value.issues.length > 0 && (
            <ul className="awareness-issues">
              {result.value.issues.map((issue) => (
                <li key={`${issue.path}:${issue.message}`}>
                  {issue.path}: {issue.message}
                </li>
              ))}
            </ul>
          )}
          <ul className="awareness-candidates">
            {result.value.candidates.map((candidate) => (
              <li key={candidate.path}>
                <div>
                  <strong>{candidate.name}</strong>
                  <div className="awareness-path">{candidate.path}</div>
                  <span className="awareness-help">
                    {candidate.role || 'No role'} · Priority {candidate.priority} ·{' '}
                    {candidate.policy}
                  </span>
                </div>
                {enrolled.has(candidate.path) ? (
                  <span role="status">Enrolled as {enrolled.get(candidate.path)}</span>
                ) : (
                  <Button
                    disabled={Boolean(pending) || stale || candidate.policy === 'off-limits'}
                    onClick={() => {
                      void perform(
                        'enrol',
                        { root: candidate.root, path: candidate.path },
                        (value) => {
                          const workspace = object(value)
                          return {
                            id: string(workspace.id, 'workspace ID'),
                            name: string(workspace.name, 'workspace name'),
                            path: string(workspace.path, 'workspace path'),
                          }
                        },
                      ).then((workspace) => {
                        if (workspace)
                          setEnrolled((current) =>
                            new Map(current).set(candidate.path, workspace.name),
                          )
                      })
                    }}
                  >
                    Enrol workspace
                  </Button>
                )}
                {candidate.policy === 'off-limits' && (
                  <span className="awareness-help">Enrolment blocked by policy.</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
