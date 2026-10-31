import { Button } from '@howaboua/howcode-sdk/ui/controls'
import type { CatalogEntry, MarketplaceState } from './contracts.js'

type Installed = MarketplaceState['installed'][number]

function InstalledStatus({ installed }: { installed: Installed }) {
  return (
    <>
      <p>
        {installed.version} installed · {installed.enabled ? 'Enabled' : 'Disabled'} ·{' '}
        {installed.activation.status}
        {installed.activation.reason ? `: ${installed.activation.reason}` : ''}
      </p>
      {installed.managed ? null : (
        <p>Managed by {installed.source}. Use Components to manage this installation.</p>
      )}
    </>
  )
}

function PackageRow({
  entry,
  installed,
  disabled,
  inspect,
  disable,
}: {
  entry: CatalogEntry
  installed: Installed | undefined
  disabled: boolean
  inspect: () => void
  disable: (installed: Installed) => void
}) {
  const exact = installed?.version === entry.version
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-[1_1_16rem]">
        <p className="break-all font-medium">
          {entry.package} <span className="font-normal">{entry.version}</span>
        </p>
        <p>{entry.description}</p>
        {installed ? <InstalledStatus installed={installed} /> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {exact && installed?.enabled ? null : (
          <Button disabled={disabled || Boolean(installed && !installed.managed)} onClick={inspect}>
            {exact ? 'Review and enable' : 'Review package'}
          </Button>
        )}
        {installed?.managed && installed.enabled ? (
          <Button disabled={disabled} onClick={() => disable(installed)}>
            Disable
          </Button>
        ) : null}
      </div>
    </li>
  )
}

export function CatalogList({
  state,
  pending,
  inspect,
  disable,
}: {
  state: MarketplaceState
  pending: boolean
  inspect: (entry: CatalogEntry) => void
  disable: (installed: Installed) => void
}) {
  const outsideCatalog = state.installed.filter(
    (item) => !state.catalog?.components.some((entry) => entry.package === item.name),
  )
  return (
    <section aria-label={state.catalog?.name ?? 'Installed packages'}>
      {state.catalog ? (
        <h3 className="mb-2 font-medium">{state.catalog.name}</h3>
      ) : (
        <p>Load a Durable component catalogue to browse packages.</p>
      )}
      {state.catalog?.components.length === 0 ? <p>This catalogue has no components.</p> : null}
      <ul className="divide-y divide-[var(--border)]">
        {state.catalog?.components.map((entry) => (
          <PackageRow
            key={entry.package}
            entry={entry}
            installed={state.installed.find((item) => item.name === entry.package)}
            disabled={pending || !state.available}
            inspect={() => inspect(entry)}
            disable={disable}
          />
        ))}
      </ul>
      {outsideCatalog.length > 0 ? (
        <>
          <h3 className="mt-4 font-medium">Installed outside this catalogue</h3>
          <ul className="divide-y divide-[var(--border)]">
            {outsideCatalog.map((item) => (
              <li key={item.name} className="flex flex-wrap justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="break-all font-medium">{item.name}</p>
                  <InstalledStatus installed={item} />
                </div>
                {item.managed && item.enabled ? (
                  <Button disabled={pending || !state.available} onClick={() => disable(item)}>
                    Disable
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  )
}
