/** Only identity classification is needed here; creation and routing remain host-owned. */
export function isLocalConversationId(id: string | null | undefined) {
  return typeof id === 'string' && id.startsWith('local://')
}
export function getPersistedConversationId(id: string | null | undefined) {
  return typeof id === 'string' && id.length > 0 && !isLocalConversationId(id) ? id : null
}
