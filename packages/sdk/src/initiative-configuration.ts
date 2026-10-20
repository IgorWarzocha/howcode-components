/** Actual Initiative policy and durable source status, not a saved setup preference. */
export type InitiativeConfiguration = {
  mode: 'off' | 'adaptive'
  level: 'off' | 'low' | 'normal' | 'high'
  operational: boolean
  detail: string
}
export type PluginInitiativeConfiguration = {
  configure: (input: {
    workspaceId: string
    mode: 'off' | 'adaptive'
    level?: 'off' | 'low' | 'normal' | 'high'
  }) => Promise<InitiativeConfiguration>
  inspect: (input: { workspaceId: string }) => Promise<InitiativeConfiguration>
}
