import { DisclosureSection } from '@howaboua/howcode-sdk/common/disclosure-section'
import { ViewHeader } from '@howaboua/howcode-sdk/common/view-header'
import { ViewShell } from '@howaboua/howcode-sdk/common/view-shell'
import {
  appToneDangerClass,
  appToneMutedClass,
  appTypeGroupTextClass,
} from '@howaboua/howcode-sdk/ui/typography-scale'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { ArrowUpRight } from 'lucide-react'
import { useSkillsHost } from '../host.js'
import { PiResourceScopeSwitcher } from '../scope/pi-resource-scope-switcher'
import { skillsViewShellClass } from '../screen-classes'
import { BrowseSkillsSection } from './components/browse-skills-section'
import { InstalledSkillsSection } from './components/installed-skills-section'
import { ScanSourcesSection } from './components/scan-sources-section.js'
import { useSkillsController } from './hooks/useSkillsController'
import type { SkillsViewProps } from './types'

function SkillsMetaLink() {
  const { openUrl: openPiResourceUrl } = useSkillsHost()
  return (
    <span
      className={cn(
        `${appTypeGroupTextClass} ${appToneMutedClass}`,
        'inline-flex items-center gap-1',
      )}
    >
      <span>via</span>
      <button
        type="button"
        className="group inline-flex items-center gap-0.5 p-0 text-inherit"
        onClick={() => void openPiResourceUrl('https://skills.sh')}
        aria-label="Open skills.sh"
        data-tooltip="Open skills.sh"
      >
        <span className="transition-colors duration-150 ease-out group-hover:text-[color:var(--accent)]">
          skills.sh
        </span>
        <ArrowUpRight
          size={12}
          className="transition-colors duration-150 ease-out group-hover:text-[color:var(--accent)]"
        />
      </button>
    </span>
  )
}

function DesktopRequiredState({ onClose }: { onClose: () => void }) {
  return (
    <ViewShell className={`${skillsViewShellClass} gap-8`}>
      <ViewHeader
        title="Skills"
        meta={<SkillsMetaLink />}
        onClose={onClose}
        closeLabel="Close skills"
      />
      <div className={`px-2 py-1.5 ${appTypeGroupTextClass} ${appToneMutedClass}`}>
        Desktop build required.
      </div>
    </ViewShell>
  )
}

export function SkillsView({
  directoryPath,
  onDirectoryTargetSelected,
  onSetDirectoryScopeActive,
  onClose,
}: SkillsViewProps) {
  const controller = useSkillsController({
    directoryPath,
    onDirectoryTargetSelected,
    onSetDirectoryScopeActive,
  })

  if (!controller.desktopSkillsAvailable) {
    return <DesktopRequiredState onClose={onClose} />
  }

  return (
    <ViewShell className={skillsViewShellClass}>
      <ViewHeader
        title="Skills"
        meta={<SkillsMetaLink />}
        onClose={onClose}
        closeLabel="Close skills"
        actions={
          <PiResourceScopeSwitcher
            label="Skill"
            value={controller.installScope}
            counts={{
              global: controller.globalSkillCount,
              directory: controller.directorySkillCount,
            }}
            onChange={controller.setInstallScope}
          />
        }
      />

      <output className="sr-only" aria-live="polite">
        {controller.actionError ?? ''}
      </output>
      {controller.actionError ? (
        <div
          className={cn(
            `px-2 py-1.5 ${appTypeGroupTextClass} ${appToneMutedClass}`,
            appToneDangerClass,
          )}
        >
          {controller.actionError}
        </div>
      ) : null}

      {controller.settingsQuery.data ? (
        <ScanSourcesSection
          settings={controller.settingsQuery.data}
          scope={controller.installScope === 'directory' ? 'directory' : 'user'}
          pending={controller.settingsMutation.isPending || controller.hasPendingInstall}
          onChange={controller.saveSettings}
        />
      ) : controller.settingsQuery.isError ? (
        <div className={`grid gap-2 px-2 ${appTypeGroupTextClass}`}>
          <p>Could not load skill scan folders.</p>
          <button type="button" onClick={() => void controller.settingsQuery.refetch()}>
            Retry
          </button>
        </div>
      ) : (
        <p className={`px-2 ${appTypeGroupTextClass} ${appToneMutedClass}`}>
          Loading scan folders…
        </p>
      )}

      <DisclosureSection
        title="Installed"
        open={controller.installedOpen}
        onToggle={() => controller.setInstalledOpen((current) => !current)}
        forceMountContent
        chevronPosition="right"
      >
        <InstalledSkillsSection
          installScope={controller.installScope}
          expanded={controller.installedOpen}
          skills={controller.visibleConfiguredSkills}
          isPendingRemove={controller.isPendingRemove}
          onRemove={controller.handleRemove}
        />
      </DisclosureSection>

      <BrowseSkillsSection
        installedSkillSlugs={controller.installedSkillSlugs}
        onInstall={controller.handleInstall}
        isPendingInstall={controller.isPendingInstall}
        hasPendingInstall={controller.hasPendingInstall}
      />
    </ViewShell>
  )
}
