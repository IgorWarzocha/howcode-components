import { useGitRendererInput } from '@howaboua/howcode-sdk/git-renderer'
import { Checkbox } from '@howaboua/howcode-sdk/ui/controls'
import { SegmentedControl } from '@howaboua/howcode-sdk/ui/inline-select'
import * as Schema from 'effect/Schema'
import { type ReactNode, useState } from 'react'
import { GitWorkspaceRendererPortSchema } from '../renderer-port.js'
import { formatGitSettingsUpdate, type GitSettings, type GitSettingsPort } from './contracts.js'
import { SettingsModelWorkflowControls } from './model-controls.js'

function Row({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <div>{title}</div>
        <div className="text-xs text-[color:var(--muted)]">{description}</div>
      </div>
      {children}
    </div>
  )
}

function Settings({ port }: { port: GitSettingsPort }) {
  const [openSelectId, setOpenSelectId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const settings = port.appSettings
  const update = async <Key extends keyof GitSettings>(key: Key, value: GitSettings[Key]) => {
    setError(null)
    try {
      const result = await port.update(formatGitSettingsUpdate(key, value))
      if (result && typeof result === 'object' && 'ok' in result && result.ok === false) {
        const detail = 'result' in result ? result.result : null
        throw new Error(
          detail &&
            typeof detail === 'object' &&
            'error' in detail &&
            typeof detail.error === 'string'
            ? detail.error
            : 'Failed to update Git settings.',
        )
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }
  const selectModel = (id: string) => {
    const model = port.availableModels.find((value) => `${value.provider}/${value.id}` === id)
    if (id === 'composer-default') void update('gitCommitMessageModel', null)
    else if (model) void update('gitCommitMessageModel', { provider: model.provider, id: model.id })
  }
  return (
    <div>
      {error ? <div role="alert">{error}</div> : null}
      <Row title="Commit action default" description="Default global commit action.">
        <SegmentedControl
          columnsClassName="grid-cols-2"
          value={settings.gitOpsDefaultMode}
          options={[
            { value: 'commit', label: 'Commit' },
            { value: 'commit-push', label: 'Commit & push' },
          ]}
          onChange={(value) => void update('gitOpsDefaultMode', value)}
        />
      </Row>
      <Row title="Diff comparison default" description="Default baseline setting for git summary.">
        <SegmentedControl
          columnsClassName="grid-cols-4"
          className="gap-1"
          value={settings.gitDiffBaselineDefault.kind}
          options={[
            { value: 'head', label: 'Last' },
            { value: 'previous', label: 'Prev' },
            { value: 'dev-branch', label: 'Dev' },
            { value: 'main-branch', label: 'Default' },
          ]}
          onChange={(kind) => void update('gitDiffBaselineDefault', { kind })}
        />
      </Row>
      <Row title="Diff view default" description="Default layout for the diff panel.">
        <SegmentedControl
          columnsClassName="grid-cols-2"
          value={settings.gitDiffRenderModeDefault}
          options={[
            { value: 'stacked', label: 'Unified' },
            { value: 'split', label: 'Split' },
          ]}
          onChange={(value) => void update('gitDiffRenderModeDefault', value)}
        />
      </Row>
      <Row title="Diff file tree" description="Default visibility for the diff file tree.">
        <Checkbox
          checked={settings.gitDiffFileTreeDefaultVisible}
          aria-label="Show file tree"
          onChange={() =>
            void update('gitDiffFileTreeDefaultVisible', !settings.gitDiffFileTreeDefaultVisible)
          }
        />
      </Row>
      <Row title="Untracked files" description="Include untracked files in diffs by default.">
        <Checkbox
          checked={settings.gitDiffIncludeUntrackedDefault}
          aria-label="Include untracked"
          onChange={() =>
            void update('gitDiffIncludeUntrackedDefault', !settings.gitDiffIncludeUntrackedDefault)
          }
        />
      </Row>
      <Row
        title="Git commit messages"
        description="Default model and reasoning for generated commit messages."
      >
        <SettingsModelWorkflowControls
          availableModels={port.availableModels}
          availableThinkingLevels={port.availableThinkingLevels}
          currentModel={port.currentModel}
          idPrefix="git-commit-models"
          selection={settings.gitCommitMessageModel}
          thinkingLevel={settings.gitCommitMessageThinkingLevel}
          openSelectId={openSelectId}
          setOpenSelectId={setOpenSelectId}
          onSelectModel={selectModel}
          onSelectThinkingLevel={(value) => {
            if (value !== null) void update('gitCommitMessageThinkingLevel', value)
          }}
        />
      </Row>
    </div>
  )
}

export function GitSettingsContent() {
  const input = useGitRendererInput()
  const port =
    input === undefined
      ? undefined
      : Schema.decodeUnknownSync(GitWorkspaceRendererPortSchema)(input)
  return port?.settings ? <Settings port={port.settings} /> : null
}
