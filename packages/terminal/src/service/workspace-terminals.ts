import { resolveDirectoryIdentity } from '@howaboua/howcode-sdk/node/directory-identity'
import type { TerminalService } from '../contracts.js'

export function createWorkspaceTerminalOperations(runtime: TerminalService) {
  async function listWorkspaceTerminals(directoryId: string) {
    const directoryIdentity = await resolveDirectoryIdentity(directoryId)
    const snapshots = await runtime.listTerminals()
    const matchingSnapshots = await Promise.all(
      snapshots.map(async (snapshot) =>
        (await resolveDirectoryIdentity(snapshot.directoryId)) === directoryIdentity
          ? snapshot
          : null,
      ),
    )
    return matchingSnapshots.filter((snapshot) => snapshot !== null)
  }

  async function hasActiveWorkspaceTerminal(directoryId: string) {
    const snapshots = await listWorkspaceTerminals(directoryId)
    return snapshots.some(
      (snapshot) => snapshot.status === 'starting' || snapshot.status === 'running',
    )
  }

  async function closeWorkspaceTerminals(directoryId: string) {
    const snapshots = await listWorkspaceTerminals(directoryId)
    await Promise.all(
      snapshots.map((snapshot) =>
        runtime.closeTerminal({ sessionId: snapshot.sessionId, deleteHistory: true }),
      ),
    )
  }

  return { hasActiveWorkspaceTerminal, closeWorkspaceTerminals }
}
