import type { ComposerThinkingLevel } from './desktop-composer-contracts.js'

/** Credential-free model identity from the host's currently available local catalogue. */
export type SetupModel = {
  readonly provider: string
  readonly modelId: string
  readonly name: string
  readonly thinkingLevels: readonly ComposerThinkingLevel[]
}

/** A standalone app command, not the backend IPC worker's invocation. */
export type SetupLaunchFacts = {
  readonly executable: string
  readonly args: readonly string[]
  /** Explicit nonsecret app paths required by this command, never copied process environment. */
  readonly environment: Readonly<Record<string, string>>
  readonly profileDirectory: string
  readonly agentDirectory: string
  readonly cwd: string
  readonly platform: string
}

/** Host-owned primitives; the component owns setup policy, state and verification. */
export type PluginSetupHost = {
  /** Begin the explicitly requested setup turn, without recording human-prompt activity. */
  begin: (input: { conversationId: string; requestId: string; message: string }) => Promise<void>
  models: () => Promise<SetupModel[]>
  /** Changes only this conversation; returning profiles retain their global defaults. */
  selectModel: (input: {
    conversationId: string
    provider: string
    modelId: string
    thinkingLevel?: ComposerThinkingLevel
  }) => Promise<void>
  /** Paths and safe arguments only: never credentials or a copy of the process environment. */
  launchFacts: () => Promise<SetupLaunchFacts>
}
