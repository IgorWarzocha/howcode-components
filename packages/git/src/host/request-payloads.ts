import { isDirectoryDiffBaseline } from '../action-payloads.js'
import type { GitRequestMap } from './contracts.js'

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('Invalid Git request object.')
  return value as Record<string, unknown>
}
function text(value: unknown, field: string) {
  if (typeof value !== 'string' || value.length === 0)
    throw new Error(`Invalid Git request ${field}.`)
  return value
}
function nullableText(value: unknown, field: string) {
  return value === null || value === undefined ? null : text(value, field)
}
export function directoryRequest(value: unknown) {
  return { directoryId: text(object(value).directoryId, 'directoryId') }
}
export function diffRequest(value: unknown) {
  const body = object(value)
  const baseline = body.baseline ?? null
  const includeUntracked = body.includeUntracked ?? false
  if (baseline !== null && !isDirectoryDiffBaseline(baseline))
    throw new Error('Invalid Git request baseline.')
  if (typeof includeUntracked !== 'boolean')
    throw new Error('Invalid Git request includeUntracked.')
  return { ...directoryRequest(body), baseline, includeUntracked }
}
export function streamRequest(value: unknown) {
  const body = object(value)
  return { ...diffRequest(body), streamId: nullableText(body.streamId, 'streamId') }
}
export function cancelRequest(value: unknown) {
  return { streamId: text(object(value).streamId, 'streamId') }
}
export function imageRequest(
  value: unknown,
): GitRequestMap['getDirectoryDiffImagePreview']['params'] {
  const body = object(value)
  const side = body.side
  if (side !== 'old' && side !== 'new') throw new Error('Invalid Git request side.')
  return { ...diffRequest(body), path: text(body.path, 'path'), side }
}
export function contentsRequest(value: unknown) {
  const body = object(value)
  // oldPath is nullable, not optional: a missing side is a malformed protocol request.
  if (body.oldPath === undefined) throw new Error('Invalid Git request oldPath.')
  return {
    ...directoryRequest(body),
    baselineRevision: text(body.baselineRevision, 'baselineRevision'),
    oldPath: nullableText(body.oldPath, 'oldPath'),
    newPath: text(body.newPath, 'newPath'),
  }
}
export function commitsRequest(value: unknown) {
  const body = object(value)
  const limit = body.limit ?? null
  if (limit !== null && !(typeof limit === 'number' && Number.isSafeInteger(limit)))
    throw new Error('Invalid Git request limit.')
  return { ...directoryRequest(body), limit }
}
