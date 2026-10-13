import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useSkillsHost } from '../host.js'
import type { PiResourceInstallScope } from './types'

export function usePiResourceInstallScope({
  directoryPath,
  onDirectoryTargetSelected,
  onSetDirectoryScopeActive,
}: {
  directoryPath: string | null
  onDirectoryTargetSelected?: (() => void) | undefined
  onSetDirectoryScopeActive: (active: boolean) => void
}) {
  const { subscribeDirectoryTarget } = useSkillsHost()
  const [installScope, setInstallScope] = useState<PiResourceInstallScope>('global')
  const normalizedDirectoryPath = directoryPath?.trim() ? directoryPath : null
  const previousDirectoryPathRef = useRef(normalizedDirectoryPath)
  const notifyDirectoryScopeActive = useEffectEvent(onSetDirectoryScopeActive)

  // Target selection is intentionally reinforced at three points: the sidebar click keeps
  // target mode highlighted, its event selects WorkingDirectory scope, and this path-change callback
  // keeps target mode active after the asynchronous directory selection reconciles.
  useEffect(() => {
    if (previousDirectoryPathRef.current === normalizedDirectoryPath) return
    previousDirectoryPathRef.current = normalizedDirectoryPath
    onDirectoryTargetSelected?.()
  }, [normalizedDirectoryPath, onDirectoryTargetSelected])

  useEffect(() => {
    const selectDirectoryScope = () => setInstallScope('directory')
    return subscribeDirectoryTarget(selectDirectoryScope)
  }, [subscribeDirectoryTarget])

  useEffect(() => {
    notifyDirectoryScopeActive(installScope === 'directory' || installScope === 'chat')
    return () => notifyDirectoryScopeActive(false)
  }, [installScope])

  return {
    installScope,
    normalizedDirectoryPath,
    directoryScopeAvailable: normalizedDirectoryPath !== null,
    setInstallScope,
  }
}
