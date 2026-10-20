import type { PluginGitProgress } from './git-progress.js'

export type WorkspaceHostWorkspace = {
  id: string
  name: string
  path: string | null
  /** Unknown for historical input without trusted human provenance. */
  lastHumanMessageAt: number | null
  lastHowcodeActivityAt: number | null
}

/** Native workspace identity and explicit enrolment, independent of optional residents. */
export type PluginWorkspaceHost = {
  /** Profile data location; each component owns its configuration files and their lifecycle. */
  dataDirectory: string
  list: () => Promise<WorkspaceHostWorkspace[]>
  /** Enrol an existing directory without creating a conversation or resident. */
  enrol: (input: { path: string; name?: string }) => Promise<WorkspaceHostWorkspace>
  /** Optional Git-owned read; provider absence or failure must not be reported as a clean tree. */
  gitProgress?: PluginGitProgress
}
