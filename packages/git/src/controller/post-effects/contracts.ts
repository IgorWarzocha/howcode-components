export type ActionPayload = Record<string, unknown>
export function getPayloadDirectoryId(payload: ActionPayload) {
  if (typeof payload.directoryId === 'string') return payload.directoryId
  return typeof payload.rootDirectoryId === 'string' ? payload.rootDirectoryId : null
}
