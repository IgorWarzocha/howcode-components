import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import * as Schema from 'effect/Schema'

const PreferencesSchema = Schema.Struct({ catalogUrl: Schema.String })
const decodePreferences = Schema.decodeUnknownSync(PreferencesSchema)

export function catalogUrl(value: string) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error('Catalogue sources must use HTTPS without embedded credentials.')
  return url.href
}

export function createPreferences(dataDirectory: string) {
  const directory = path.join(dataDirectory, 'components', 'marketplace')
  const filename = path.join(directory, 'settings.json')
  let source = ''
  try {
    const saved = decodePreferences(JSON.parse(readFileSync(filename, 'utf8')))
    source = saved.catalogUrl ? catalogUrl(saved.catalogUrl) : ''
  } catch (failure) {
    if (!(failure instanceof Error && 'code' in failure && failure.code === 'ENOENT')) throw failure
  }
  return {
    read: () => source,
    save(value: string) {
      const next = value.trim() ? catalogUrl(value.trim()) : ''
      mkdirSync(directory, { recursive: true })
      writeFileSync(`${filename}.partial`, JSON.stringify({ catalogUrl: next }))
      renameSync(`${filename}.partial`, filename)
      source = next
      return source
    },
  }
}
