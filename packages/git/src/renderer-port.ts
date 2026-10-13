import * as Schema from 'effect/Schema'
import { DiffPreferencesHostSchema, GitSettingsPortSchema } from './controller/input-schemas.js'
import type { GitActionInvoker, RenderGitDraftInput } from './ui/contracts.js'

const callback = Schema.declare((value): value is () => void => typeof value === 'function')
const gitState = Schema.Struct({
  directoryId: Schema.String,
  isGitRepo: Schema.Boolean,
  branch: Schema.NullOr(Schema.String),
  branches: Schema.mutable(Schema.Array(Schema.String)),
  defaultBranchName: Schema.NullOr(Schema.String),
  devBranchName: Schema.NullOr(Schema.String),
  mainBranchName: Schema.NullOr(Schema.String),
  fileCount: Schema.Number,
  stagedFileCount: Schema.Number,
  unstagedFileCount: Schema.Number,
  untrackedFileCount: Schema.Number,
  insertions: Schema.Number,
  deletions: Schema.Number,
  hasOrigin: Schema.Boolean,
  originName: Schema.NullOr(Schema.String),
  originUrl: Schema.NullOr(Schema.String),
  gitOpsModeOverride: Schema.NullOr(Schema.Literals(['commit', 'commit-push'])),
  worktrees: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        path: Schema.String,
        branch: Schema.NullOr(Schema.String),
        head: Schema.NullOr(Schema.String),
        detached: Schema.Boolean,
      }),
    ),
  ),
})

/** Host callbacks and persisted choices; review state and native work remain renderer-owned. */
export const GitWorkspaceRendererPortSchema = Schema.Struct({
  settings: Schema.optionalKey(GitSettingsPortSchema),
  directoryId: Schema.String,
  conversationId: Schema.NullOr(Schema.String),
  directoryGitState: Schema.NullOr(gitState),
  activeChatId: Schema.NullOr(Schema.String),
  preferencesHost: DiffPreferencesHostSchema,
  detailOpen: Schema.Boolean,
  selectedFilePath: Schema.NullOr(Schema.String),
  loading: Schema.Boolean,
  shellState: Schema.Struct({
    appSettings: Schema.Struct({
      hoverToFocus: Schema.Boolean,
      hoverToBlur: Schema.Boolean,
      gitOpsDefaultMode: Schema.Literals(['commit', 'commit-push']),
      gitDiffFileTreeDefaultVisible: Schema.Boolean,
      gitDiffIncludeUntrackedDefault: Schema.Boolean,
      composerStreamingBehavior: Schema.Literals(['steer', 'followUp', 'stop']),
    }),
    directories: Schema.mutable(
      Schema.Array(
        Schema.Struct({
          id: Schema.String,
          worktree: Schema.optionalKey(
            Schema.NullOr(
              Schema.Struct({ parentBranchName: Schema.optionalKey(Schema.NullOr(Schema.String)) }),
            ),
          ),
        }),
      ),
    ),
  }),
  onAction: Schema.declare((value): value is GitActionInvoker => typeof value === 'function'),
  onOpenDetail: callback,
  onCloseDetail: callback,
  onOpenWorktreeFile: Schema.declare(
    (value): value is (filePath: string) => void => typeof value === 'function',
  ),
  renderDraftInput: Schema.optionalKey(
    Schema.declare((value): value is RenderGitDraftInput => typeof value === 'function'),
  ),
})

export type GitWorkspaceRendererPort = typeof GitWorkspaceRendererPortSchema.Type
