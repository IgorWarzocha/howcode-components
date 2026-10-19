import type { Usage, View } from './contracts.js'

export function inventory(view: View, model: string) {
  const enabled = new Set(
    view.extensions
      .filter((extension) => extension.selected)
      .flatMap((extension) => extension.tools),
  )
  const calls = view.usage.filter((row) => !model || row.model === model)
  const used = new Set(calls.map((row) => row.tool))
  return { enabled, calls, used: [...enabled].filter((tool) => used.has(tool)).length }
}

export function ToolTable({ view, model }: { view: View; model: string }) {
  const { enabled, calls } = inventory(view, model)
  const available = new Set(view.extensions.flatMap((extension) => extension.tools))
  const tools = [...new Set([...available, ...calls.map((row) => row.tool)])]
  const totals = new Map<string, Usage>()
  for (const row of calls) {
    const previous = totals.get(row.tool)
    totals.set(
      row.tool,
      previous
        ? {
            ...row,
            calls: previous.calls + row.calls,
            nested: previous.nested + row.nested,
            success: previous.success + row.success,
            error: previous.error + row.error,
            unknown: previous.unknown + row.unknown,
            active: previous.active + row.active,
            interrupted: previous.interrupted + row.interrupted,
          }
        : row,
    )
  }
  tools.sort(
    (a, b) =>
      Number(enabled.has(b)) - Number(enabled.has(a)) ||
      Number(available.has(b)) - Number(available.has(a)) ||
      (totals.get(b)?.calls ?? 0) - (totals.get(a)?.calls ?? 0) ||
      a.localeCompare(b),
  )
  return (
    <div className="tool-usage-table">
      <table>
        <caption>Current enabled inventory first; historical calls to other tools below.</caption>
        <thead>
          <tr>
            <th scope="col">Tool / capability</th>
            <th scope="col">Now</th>
            <th scope="col">Calls</th>
            <th scope="col">Success</th>
            <th scope="col">Error</th>
            <th scope="col">Other</th>
          </tr>
        </thead>
        <tbody>
          {tools.map((tool) => {
            const row = totals.get(tool)
            const owners = view.extensions.filter((extension) => extension.tools.includes(tool))
            return (
              <tr key={tool}>
                <th scope="row">
                  <code>{tool}</code>
                  <small>
                    {owners.map((extension) => extension.name).join(', ') ||
                      'Not in current inventory'}
                  </small>
                  <NestedCalls row={row} />
                </th>
                <td>
                  {enabled.has(tool) ? 'Enabled' : owners.length > 0 ? 'Disabled' : 'Unavailable'}
                </td>
                <td>{row?.calls ?? 0}</td>
                <td>{row?.success ?? 0}</td>
                <td>{row?.error ?? 0}</td>
                <td>
                  {row ? (
                    <>
                      {row.active > 0 && <small>{row.active} active</small>}
                      {row.interrupted > 0 && (
                        <small>{row.interrupted} interrupted / faulted</small>
                      )}
                      {row.unknown > 0 && <small>{row.unknown} unknown outcome</small>}
                      {row.active + row.interrupted + row.unknown === 0 && '—'}
                    </>
                  ) : (
                    'No recorded calls'
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {tools.length === 0 && <p>No tools in this inventory or retained task history.</p>}
    </div>
  )
}

function NestedCalls({ row }: { row: Usage | undefined }) {
  return row && row.nested > 0 ? <small>{row.nested} nested calls</small> : null
}
