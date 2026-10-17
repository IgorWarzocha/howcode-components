import { createServiceWork } from '@howaboua/howcode-sdk/node/service-work'
import * as Schema from 'effect/Schema'
import { getBranchName } from './service/action-payloads.js'
import { createDirectoryImport } from './service/directory-import.js'
import { loadDirectoryGitState } from './service/directory-state.js'
import { removeFullCleanDirectoryDirectories } from './service/full-clean-removal.js'
import { createWorkspaceOperations } from './service/keyed-workspace-operations.js'
import {
  getMainWorktreePath,
  switchDirectoryBranch,
  withRootGitMutation,
} from './service/repository.js'
import { recordRootGitProvenance } from './service/root-provenance.js'
import { createWorktreeActionHandler } from './service/worktree-actions.js'
import {
  type ActionHandlerResult,
  handledAction,
  type SidebarServiceHost,
  unhandledAction,
} from './service-contracts.js'

export type {
  SidebarActionData,
  SidebarActionRequest,
  SidebarServiceHost,
  StoredDirectoryWorktree,
} from './service-contracts.js'

const DirectoryRequest = Schema.Struct({ directoryId: Schema.String })
const DirectoryIdsRequest = Schema.Struct({ directoryIds: Schema.Array(Schema.String) })
const WorktreeMetadata = Schema.Struct({
  cwd: Schema.String,
  rootCwd: Schema.String,
  branchName: Schema.NullOr(Schema.String),
  parentBranchName: Schema.optional(Schema.NullOr(Schema.String)),
  gitCommonDirectoryIdentity: Schema.NullOr(Schema.String),
  isMain: Schema.Boolean,
  source: Schema.Literals(['howcode', 'imported']),
  completed: Schema.Boolean,
})
const FullCleanRequest = Schema.Struct({
  rootDirectoryId: Schema.String,
  rootWorktree: Schema.NullOr(WorktreeMetadata),
  worktrees: Schema.Array(WorktreeMetadata),
})
const ActionRequest = Schema.Struct({
  action: Schema.String,
  payload: Schema.Struct({
    directoryId: Schema.optional(Schema.String),
    rootDirectoryId: Schema.optional(Schema.String),
    branchName: Schema.optional(Schema.NullOr(Schema.String)),
    value: Schema.optional(Schema.String),
    worktreeDirectory: Schema.optional(Schema.String),
    worktreePath: Schema.optional(Schema.String),
    chatId: Schema.optional(Schema.String),
    worktrees: Schema.optional(Schema.Array(Schema.Struct({ worktreePath: Schema.String }))),
  }),
})

export function createSidebarService(host: SidebarServiceHost) {
  const work = createServiceWork('Sidebar')
  const operations = createWorkspaceOperations()
  const run = <A>(evaluate: () => Promise<A>) => work.run(() => operations.within(evaluate))
  const worktreeAction = createWorktreeActionHandler(host)
  const directoryImport = createDirectoryImport(host)
  async function handleAction(
    action: string,
    payload: import('@howaboua/howcode-sdk/sidebar-worktrees').SidebarActionPayload,
  ): Promise<ActionHandlerResult> {
    if (action === 'git.switch-branch') {
      const directoryId = payload.directoryId
      if (!directoryId) return handledAction()
      return handledAction(
        await withRootGitMutation(await getMainWorktreePath(directoryId), () =>
          switchDirectoryBranch(directoryId, payload.value ?? ''),
        ),
      )
    }
    if (action === 'chat.assign-branch') {
      if (!payload.chatId) return handledAction()
      return handledAction(
        host.assignChatBranch(payload.chatId, getBranchName(payload), payload.directoryId ?? null),
      )
    }
    return worktreeAction(action, payload)
  }
  let disposal: Promise<void> | undefined
  return {
    requests: {
      handleAction: (input: unknown) =>
        run(async () => {
          const { action } = Schema.decodeUnknownSync(Schema.Struct({ action: Schema.String }))(
            input,
          )
          if (
            action !== 'git.switch-branch' &&
            action !== 'chat.assign-branch' &&
            !action.startsWith('worktrees.')
          )
            return unhandledAction()
          const request = Schema.decodeUnknownSync(ActionRequest)(input)
          const { worktrees, ...fields } = request.payload
          return handleAction(request.action, {
            ...fields,
            ...(worktrees ? { worktrees: [...worktrees] } : {}),
          })
        }),
      'sidebar.recordRootProvenance': (input: unknown) =>
        run(() =>
          recordRootGitProvenance(
            host,
            Schema.decodeUnknownSync(DirectoryRequest)(input).directoryId,
          ),
        ),
      'sidebar.scanDirectories': (input: unknown) =>
        run(() =>
          directoryImport.scanKnownDirectories([
            ...Schema.decodeUnknownSync(DirectoryIdsRequest)(input).directoryIds,
          ]),
        ),
      'sidebar.importDirectories': (input: unknown) =>
        run(() =>
          directoryImport.importDirectories([
            ...Schema.decodeUnknownSync(DirectoryIdsRequest)(input).directoryIds,
          ]),
        ),
      'sidebar.fullClean': (input: unknown) =>
        run(() =>
          removeFullCleanDirectoryDirectories({
            ...Schema.decodeUnknownSync(FullCleanRequest)(input),
            worktrees: [...Schema.decodeUnknownSync(FullCleanRequest)(input).worktrees],
          }),
        ),
      'sidebar.getGitState': (input: unknown) =>
        run(() => {
          const { directoryId } = Schema.decodeUnknownSync(DirectoryRequest)(input)
          return loadDirectoryGitState(directoryId, null)
        }),
      'sidebar.action': (input: unknown) =>
        run(async () => {
          const request = Schema.decodeUnknownSync(ActionRequest)(input)
          const { worktrees, ...fields } = request.payload
          const payload = { ...fields, ...(worktrees ? { worktrees: [...worktrees] } : {}) }
          const result = await handleAction(request.action, payload)
          if (!result.handled) throw new Error(`Unknown Sidebar action: ${request.action}`)
          return { ok: !result.result?.error, result: result.result ?? null }
        }),
    },
    dispose() {
      disposal ??= work.stop().then(operations.dispose)
      return disposal
    },
  }
}
