/** Scheduling-owned state, read from the actual managed PULSE.md rather than setup claims. */
export type FixedInitiativeState = {
  readonly workspaceId: string
  readonly path: string
  readonly enabled: boolean
  readonly everyMinutes: number | null
  readonly target: 'resident'
  readonly managed: boolean
  readonly catchUpConcurrency: number
}

/** Narrow setup verification grant; configuration remains a Pulses feature operation. */
export type FixedInitiative = {
  inspect: () => Promise<FixedInitiativeState>
}
