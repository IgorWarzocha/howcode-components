import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { PiConfiguredSkill, SkillsPreferencesUpdate } from '../../../contracts.js'
import { useSkillsHost } from '../../host.js'
import { desktopQueryKeys } from '../../query-keys'
import { usePiResourceInstallScope } from '../../scope/use-pi-resource-install-scope'
import { usePiResourcePendingActions } from '../../scope/use-pi-resource-pending-actions'
import { getActionError, getInstalledSkillSlugs } from '../utils'

const EMPTY_CONFIGURED_SKILLS: [] = []

export function useSkillsController({
  directoryPath,
  onDirectoryTargetSelected,
  onSetDirectoryScopeActive,
}: {
  directoryPath: string | null
  onDirectoryTargetSelected?: (() => void) | undefined
  onSetDirectoryScopeActive: (active: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [installedOpen, setInstalledOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const { service, available: desktopSkillsAvailable } = useSkillsHost()
  const { installScope, normalizedDirectoryPath, setInstallScope } = usePiResourceInstallScope({
    directoryPath,
    onDirectoryTargetSelected,
    onSetDirectoryScopeActive,
  })
  const { finishPendingAction, hasPendingInstall, isPendingAction, startPendingAction } =
    usePiResourcePendingActions()

  const settingsQuery = useQuery({
    queryKey: desktopQueryKeys.skillsSettings(directoryPath),
    queryFn: () => service.getSkillsSettings({ directoryPath }),
    enabled: desktopSkillsAvailable,
  })
  const settingsMutation = useMutation({
    mutationFn: (request: SkillsPreferencesUpdate & { directoryPath: string | null }) =>
      service.updateSkillsSettings(request),
    onSuccess: (settings, request) => {
      queryClient.setQueryData(desktopQueryKeys.skillsSettings(request.directoryPath), settings)
      void queryClient.invalidateQueries({ queryKey: ['skills', 'settings'] })
      void queryClient.invalidateQueries({ queryKey: ['skills', 'configured'] })
    },
  })

  const configuredSkillsQuery = useQuery({
    queryKey: desktopQueryKeys.configuredPiSkills(directoryPath),
    queryFn: () => service.listConfiguredPiSkills({ directoryPath }),
    staleTime: 30_000,
    enabled: desktopSkillsAvailable,
  })

  const configuredSkills = configuredSkillsQuery.data ?? EMPTY_CONFIGURED_SKILLS
  const activeScope = installScope === 'directory' ? 'directory' : 'user'
  const globalSkillCount = configuredSkills.filter((skill) => skill.scope === 'user').length
  const directorySkillCount = configuredSkills.filter((skill) => skill.scope === 'directory').length
  const visibleConfiguredSkills = useMemo(
    () => configuredSkills.filter((skill) => skill.scope === activeScope),
    [activeScope, configuredSkills],
  )
  const installedSkillSlugs = useMemo(
    () => getInstalledSkillSlugs(visibleConfiguredSkills),
    [visibleConfiguredSkills],
  )
  const invalidateConfiguredSkillsCaches = (skills?: PiConfiguredSkill[]) => {
    if (skills) {
      queryClient.setQueryData(desktopQueryKeys.configuredPiSkills(directoryPath), skills)
    }

    void queryClient.invalidateQueries({
      queryKey: ['skills', 'configured'],
    })
  }

  const handleInstall = async (source: string) => {
    if (installScope === 'directory' && !normalizedDirectoryPath) {
      setActionError('Select a folder first.')
      return false
    }

    const normalizedSource = source.trim()
    const pendingAction = { kind: 'install' as const, source: normalizedSource }

    startPendingAction(pendingAction)
    setActionError(null)

    try {
      const result = await service.installPiSkill({
        source: normalizedSource,
        local: installScope === 'directory',
        directoryPath: normalizedDirectoryPath,
      })

      invalidateConfiguredSkillsCaches(result.configuredSkills)

      return true
    } catch (error) {
      setActionError(getActionError(error))
      return false
    } finally {
      finishPendingAction(pendingAction)
    }
  }

  const handleRemove = async (configuredSkill: PiConfiguredSkill) => {
    const pendingAction = { kind: 'remove' as const, source: configuredSkill.installedPath }

    startPendingAction(pendingAction)
    setActionError(null)

    try {
      const result = await service.removePiSkill({
        installedPath: configuredSkill.installedPath,
        directoryPath,
      })

      invalidateConfiguredSkillsCaches(result.configuredSkills)
    } catch (error) {
      setActionError(getActionError(error))
    } finally {
      finishPendingAction(pendingAction)
    }
  }

  return {
    actionError:
      actionError ??
      (settingsMutation.error
        ? getActionError(settingsMutation.error)
        : configuredSkillsQuery.error
          ? getActionError(configuredSkillsQuery.error)
          : null),
    settingsQuery,
    settingsMutation,
    saveSettings: (update: SkillsPreferencesUpdate) =>
      settingsMutation.mutate({ ...update, directoryPath }),
    desktopSkillsAvailable,
    globalSkillCount,
    handleInstall,
    handleRemove,
    hasPendingInstall,
    installScope,
    installedOpen,
    installedSkillSlugs,
    isPendingInstall: (source: string) => isPendingAction('install', source),
    isPendingRemove: (installedPath: string) => isPendingAction('remove', installedPath),
    directorySkillCount,
    setInstallScope,
    setInstalledOpen,
    visibleConfiguredSkills,
  }
}
