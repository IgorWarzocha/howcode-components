import * as Schema from 'effect/Schema'
import { isDirectoryDiffBaseline } from './action-payloads.js'
import type { DirectoryDiffBaseline, DirectoryDiffRenderMode } from './contracts.js'

export const GitDiffPreferencesSchema = Schema.Struct({
  baseline: Schema.declare((value): value is DirectoryDiffBaseline =>
    isDirectoryDiffBaseline(value),
  ),
  renderMode: Schema.Literals(['stacked', 'split']),
  onSetBaseline: Schema.declare(
    (value): value is (baseline: DirectoryDiffBaseline) => void => typeof value === 'function',
  ),
  onSetRenderMode: Schema.declare(
    (value): value is (mode: DirectoryDiffRenderMode) => void => typeof value === 'function',
  ),
})
export type GitDiffPreferences = typeof GitDiffPreferencesSchema.Type
export const isGitDiffPreferences = Schema.is(GitDiffPreferencesSchema)
