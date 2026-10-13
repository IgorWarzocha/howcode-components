import * as Schema from 'effect/Schema'
import { isDirectoryDiffBaseline } from '../action-payloads.js'
import type { DirectoryDiffBaseline } from '../contracts.js'
import { composerThinkingLevels, type GitSettingsPort } from '../settings/contracts.js'
import type { DiffPreferencesHost } from './useGitDiffPreferences.js'

const baseline = Schema.declare((value): value is DirectoryDiffBaseline =>
  isDirectoryDiffBaseline(value),
)
const defaultBaseline = Schema.Struct({
  kind: Schema.Literals(['head', 'previous', 'dev-branch', 'main-branch']),
})
const renderMode = Schema.Literals(['stacked', 'split'])
const callable = Schema.declare(
  (value): value is (...args: never[]) => unknown => typeof value === 'function',
)
const model = Schema.Struct({
  provider: Schema.String,
  id: Schema.String,
  name: Schema.String,
  reasoning: Schema.Boolean,
})

const settings = Schema.Struct({
  appSettings: Schema.Struct({
    gitOpsDefaultMode: Schema.Literals(['commit', 'commit-push']),
    gitDiffBaselineDefault: defaultBaseline,
    gitDiffRenderModeDefault: renderMode,
    gitDiffFileTreeDefaultVisible: Schema.Boolean,
    gitDiffIncludeUntrackedDefault: Schema.Boolean,
    gitCommitMessageModel: Schema.NullOr(
      Schema.Struct({ provider: Schema.String, id: Schema.String }),
    ),
    gitCommitMessageThinkingLevel: Schema.Literals(composerThinkingLevels),
  }),
  availableModels: Schema.Array(model),
  availableThinkingLevels: Schema.Array(Schema.Literals(composerThinkingLevels)),
  currentModel: Schema.NullOr(model),
  update: callable,
})
export const GitSettingsPortSchema = Schema.declare((value): value is GitSettingsPort =>
  Schema.is(settings)(value),
)

const preferencesHost = Schema.Struct({
  desktop: Schema.Struct({
    shellState: Schema.NullOr(
      Schema.Struct({
        appSettings: Schema.Struct({
          gitDiffBaselineDefault: defaultBaseline,
          gitDiffRenderModeDefault: renderMode,
        }),
      }),
    ),
    handleAction: callable,
  }),
  chat: Schema.Struct({
    activeData: Schema.NullOr(
      Schema.Struct({
        conversationId: Schema.String,
        messages: Schema.declare((value): value is readonly unknown[] => Array.isArray(value)),
        diffPreferences: Schema.optional(
          Schema.NullOr(
            Schema.Struct({
              baseline: Schema.NullOr(baseline),
              renderMode: Schema.NullOr(renderMode),
            }),
          ),
        ),
      }),
    ),
  }),
})
export const DiffPreferencesHostSchema = Schema.declare((value): value is DiffPreferencesHost =>
  Schema.is(preferencesHost)(value),
)
