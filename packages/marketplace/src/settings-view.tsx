import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button, Input } from '@howaboua/howcode-sdk/ui/controls'
import { useEffect, useId, useRef, useState } from 'react'
import { CatalogList } from './catalog-list.js'
import {
  type CatalogEntry,
  decodeReview,
  decodeState,
  type MarketplaceState,
  type PackageReview,
} from './contracts.js'
import { Review } from './package-review.js'

type Mutation =
  | {
      method: 'install' | 'enable'
      payload: { token: string; trust: true; requestId: string }
    }
  | {
      method: 'disable'
      payload: { package: string; version: string; requestId: string }
    }

function createRequestId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export function Settings({ host }: { host: PluginRendererHost }) {
  const sourceId = useId()
  const [state, setState] = useState<MarketplaceState | null>(null)
  const [source, setSource] = useState('')
  const [review, setReview] = useState<PackageReview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(true)
  const [retry, setRetry] = useState<Mutation | null>(null)
  const busy = useRef(true)
  useEffect(() => {
    let disposed = false
    void host
      .request('refresh', {})
      .then(
        (value) => {
          if (disposed) return
          try {
            const next = decodeState(value)
            setState(next)
            setSource(next.catalogUrl)
          } catch (failure) {
            setError(getErrorMessage(failure, 'Could not load Marketplace.'))
          }
        },
        (failure) => {
          if (!disposed) setError(getErrorMessage(failure, 'Could not load Marketplace.'))
        },
      )
      .finally(() => {
        if (!disposed) {
          busy.current = false
          setPending(false)
        }
      })
    return () => {
      disposed = true
    }
  }, [host])

  const run = async (method: string, payload: unknown = {}, mutation?: Mutation) => {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError(null)
    if (!mutation) setReview(null)
    const syncSource = !state || method === 'setSource'
    try {
      const value = await host.request(method, payload)
      if (method === 'review') {
        setReview(decodeReview(value))
      } else {
        const next = decodeState(value)
        setState(next)
        if (syncSource) setSource(next.catalogUrl)
        setReview(null)
      }
      if (mutation) setRetry(null)
    } catch (failure) {
      setError(getErrorMessage(failure, 'Marketplace request failed.'))
      setRetry(mutation ?? retry)
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  const inspect = (entry: CatalogEntry) =>
    void run('review', { package: entry.package, version: entry.version })
  const disable = (installed: MarketplaceState['installed'][number]) => {
    const mutation: Mutation = {
      method: 'disable',
      payload: {
        package: installed.name,
        version: installed.version,
        requestId: createRequestId(),
      },
    }
    void run(mutation.method, mutation.payload, mutation)
  }
  const selected =
    review &&
    state?.installed.find((item) => item.name === review.name && item.version === review.version)
  const approve = () => {
    if (!review) return
    const mutation: Mutation = {
      method: selected ? 'enable' : 'install',
      payload: { token: review.token, trust: true, requestId: createRequestId() },
    }
    void run(mutation.method, mutation.payload, mutation)
  }
  return (
    <div className="grid gap-4" aria-busy={pending}>
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void run('setSource', { catalogUrl: source })
        }}
      >
        <label htmlFor={sourceId}>Custom catalogue URL (optional)</label>
        <div className="flex flex-wrap gap-2">
          <Input
            id={sourceId}
            type="url"
            className="min-w-0 flex-[1_1_16rem]"
            value={source}
            placeholder="Bundled official catalogue"
            disabled={pending}
            onChange={(event) => setSource(event.target.value)}
          />
          <Button type="submit" disabled={pending || !state}>
            Load catalogue
          </Button>
          <Button disabled={pending} onClick={() => void run('refresh')}>
            Refresh
          </Button>
        </div>
      </form>
      {error ? <output role="alert">{error}</output> : null}
      {state?.catalogError ? <output role="alert">{state.catalogError}</output> : null}
      {retry ? (
        <div className="grid gap-2">
          <p>
            The action may have reached the host. Retrying uses the original request, not a second
            mutation.
          </p>
          <Button disabled={pending} onClick={() => void run(retry.method, retry.payload, retry)}>
            Retry {retry.method}
          </Button>
          <Button
            disabled={pending}
            onClick={() => {
              setRetry(null)
              setReview(null)
            }}
          >
            Dismiss retry without cancelling host work
          </Button>
        </div>
      ) : null}
      {state || error ? null : <p>Loading Marketplace…</p>}
      {state && !state.available ? <p>Package installation is unavailable in this host.</p> : null}
      {state ? (
        <CatalogList
          state={state}
          pending={pending || Boolean(retry)}
          inspect={inspect}
          disable={disable}
        />
      ) : null}
      {review ? (
        <Review
          key={review.token}
          review={review}
          installed={Boolean(selected)}
          pending={pending || Boolean(retry)}
          close={() => setReview(null)}
          approve={approve}
        />
      ) : null}
      <output aria-live="polite">{pending ? 'Working…' : ''}</output>
    </div>
  )
}
