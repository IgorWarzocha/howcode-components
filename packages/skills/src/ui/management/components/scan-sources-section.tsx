import { DisclosureSection } from '@howaboua/howcode-sdk/common/disclosure-section'
import { Checkbox, Field, Select } from '@howaboua/howcode-sdk/ui/controls'
import { appToneMutedClass, appTypeGroupTextClass } from '@howaboua/howcode-sdk/ui/typography-scale'
import { useState } from 'react'
import type { SkillsPreferencesUpdate, SkillsSettings } from '../../../contracts.js'

export function ScanSourcesSection({
  settings,
  scope,
  pending,
  onChange,
}: {
  settings: SkillsSettings
  scope: 'user' | 'directory'
  pending: boolean
  onChange: (update: SkillsPreferencesUpdate) => void
}) {
  const { preferences, sources } = settings
  const [scanFoldersOpen, setScanFoldersOpen] = useState(false)
  const scopedSources = sources.filter((source) => source.scope === scope)
  const destination = sources.find((source) => source.id === preferences.installSourceIds[scope])
  return (
    <div className={`grid gap-4 ${appTypeGroupTextClass}`}>
      <DisclosureSection
        title="Scan folders"
        open={scanFoldersOpen}
        onToggle={() => setScanFoldersOpen((open) => !open)}
        chevronPosition="right"
      >
        <div className="grid gap-4 px-2">
          <p className={appToneMutedClass}>
            Only checked folders are scanned. Uncheck all to stop folder discovery.
          </p>
          {(['user', 'directory'] as const).map((sourceScope) => (
            <fieldset key={sourceScope} className="grid min-w-0 gap-2" disabled={pending}>
              <legend className="mb-2">{sourceScope === 'user' ? 'User' : 'Project'}</legend>
              {sources
                .filter((source) => source.scope === sourceScope)
                .map((source) => (
                  <Field key={source.id} className="items-start gap-2">
                    <Checkbox
                      checked={preferences.scanSourceIds.includes(source.id)}
                      onChange={(event) => {
                        const scanSourceIds = event.currentTarget.checked
                          ? [...preferences.scanSourceIds, source.id]
                          : preferences.scanSourceIds.filter((id) => id !== source.id)
                        onChange({ scanSourceIds })
                      }}
                    />
                    <span className="grid min-w-0 gap-0.5">
                      <span>{source.label}</span>
                      <span className={`break-all ${appToneMutedClass}`}>
                        {source.path ??
                          `${source.projectRelativePath} (relative to the selected project)`}
                      </span>
                    </span>
                  </Field>
                ))}
            </fieldset>
          ))}
          <p className={appToneMutedClass}>
            Packaged skills from enabled capabilities remain available separately from folder scans.
          </p>
        </div>
      </DisclosureSection>
      <div className="grid gap-1 px-2">
        <Field className="grid gap-1">
          <span>Install new skills in</span>
          <Select
            value={preferences.installSourceIds[scope]}
            disabled={pending}
            onChange={(event) =>
              onChange({
                installSourceIds: {
                  ...preferences.installSourceIds,
                  [scope]: event.currentTarget.value,
                },
              })
            }
          >
            {scopedSources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.label}
              </option>
            ))}
          </Select>
        </Field>
        <p className={`break-all ${appToneMutedClass}`}>
          {destination?.path ?? 'Select a folder before installing.'}
        </p>
        <p className={appToneMutedClass}>
          Each install uses this folder only, not every checked folder.
          {destination && !preferences.scanSourceIds.includes(destination.id)
            ? ' This destination is not scanned; check it above to discover installed skills.'
            : ''}
        </p>
      </div>
    </div>
  )
}
