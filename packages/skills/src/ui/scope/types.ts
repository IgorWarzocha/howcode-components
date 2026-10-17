export type PiResourceInstallScope = 'global' | 'directory'

export type PiResourcePendingAction = {
  kind: 'install' | 'remove'
  source: string
}
