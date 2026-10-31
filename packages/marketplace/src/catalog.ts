import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { parseComponentCatalog } from '@howaboua/pi-durable-components'
import { catalogUrl } from './preferences.js'

const maximumCatalogBytes = 1024 * 1024

async function requestCatalog(source: string, signal: AbortSignal) {
  let target = catalogUrl(source)
  for (let redirects = 0; redirects <= 5; redirects++) {
    const response = await fetch(target, {
      signal,
      redirect: 'manual',
      credentials: 'omit',
      headers: { accept: 'application/json' },
    })
    if (response.status < 300 || response.status >= 400) return response
    await response.body?.cancel()
    const location = response.headers.get('location')
    if (!location) throw new Error(`Catalogue redirect has no location: HTTP ${response.status}.`)
    target = catalogUrl(new URL(location, target).href)
  }
  throw new Error('Catalogue source exceeded five redirects.')
}

/** Catalogue loading is data-only; npm intake and package activation stay with the host. */
export async function loadCatalog(source: string, signal: AbortSignal) {
  if (!source) {
    const filename = createRequire(import.meta.url).resolve(
      '@howaboua/pi-durable-components/catalogue.json',
    )
    return parseComponentCatalog(JSON.parse(await readFile(filename, { encoding: 'utf8', signal })))
  }
  const response = await requestCatalog(
    source,
    AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  )
  if (!response.ok) throw new Error(`Catalogue request failed: HTTP ${response.status}.`)
  if (!response.body) throw new Error('Catalogue response has no body.')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const result = await reader.read()
      if (result.done) break
      size += result.value.byteLength
      if (size > maximumCatalogBytes) throw new Error('Catalogue exceeds the 1 MiB limit.')
      chunks.push(result.value)
    }
  } finally {
    await reader.cancel()
    reader.releaseLock()
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return parseComponentCatalog(JSON.parse(new TextDecoder().decode(bytes)))
}
