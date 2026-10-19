import type {
  DraftInputApi,
  DraftInputCommandProps,
  DraftInputControlsProps,
  DraftInputProps,
  DraftInputScope,
} from '@howaboua/howcode-sdk/draft-input'
import type { PluginRendererContribution } from '@howaboua/howcode-sdk/plugins'
import { useEffect } from 'react'
import { useDictation } from './context.js'
import { Settings } from './settings-view.js'
import { useDictationCommand } from './ui/command.js'
import { ComposerDictationControls } from './ui/composer-dictation-controls.js'
import { useComposerDictation } from './ui/useComposerDictation.js'

function useDraftInput(scope: DraftInputScope) {
  const { settings } = useDictation(scope.host)
  return useComposerDictation({
    ...scope,
    dictationModelId: settings.modelId,
    preferredEngine: settings.preferredEngine,
    grokAccess: settings.grokAccess,
    dictationMaxDurationSeconds: settings.maxDurationSeconds,
  })
}
function Controls(props: DraftInputControlsProps) {
  const { settings, save } = useDictation(props.host)
  return (
    <ComposerDictationControls
      {...props}
      showDictationButton={props.showDictationButton && settings.showButton}
      onAction={async () => save({ ...settings, showButton: false })}
    />
  )
}
function useCommand(props: DraftInputCommandProps) {
  const { settings } = useDictation(props.host)
  useDictationCommand({
    ...props,
    showDictationButton: props.showDictationButton && settings.showButton,
  })
}
function DraftInput(props: DraftInputProps) {
  const input = useDraftInput(props)
  const transcribing = input.dictationInterimText.length > 0
  useCommand({
    host: props.host,
    composerPanelRef: props.composerPanelRef,
    inputLocked: props.inputLocked,
    showDictationButton: true,
    toggleDictation: input.toggleDictation,
    hasDictationSession: input.hasDictationSession,
    defaultDictationTarget: false,
  })
  useEffect(() => {
    if (!(input.dictationActive || transcribing)) return
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      ;(document.activeElement as HTMLElement | null)?.blur()
      void input.cancelDictation()
    }
    window.addEventListener('keydown', cancel, true)
    return () => window.removeEventListener('keydown', cancel, true)
  }, [input.cancelDictation, input.dictationActive, transcribing])
  return props.children({
    onKeyDown: (event) => {
      if (event.key !== 'Escape' || !(input.dictationActive || transcribing)) return
      event.preventDefault()
      void input.cancelDictation()
    },
    leadingAdornment: (
      <Controls
        {...input}
        host={props.host}
        dictationTranscribing={transcribing}
        showDictationButton={!props.inputLocked}
        onOpenSettingsView={props.onOpenSettingsView}
      />
    ),
  })
}
const draftInput = {
  DraftInput,
  useDraftInput,
  Controls,
  useCommand,
} satisfies DraftInputApi
export default {
  draftInput,
  component: {
    id: 'dictation',
    views: [],
    selectedConversationViews: [],
    utilityViews: [],
    keybindings: [
      {
        id: 'dictation.toggle',
        renderer: true,
        allowFromTextInput: ({ composerTarget, activeView }) =>
          composerTarget || activeView === 'inbox',
      },
    ],
  },
  settings: { label: 'Dictation', description: 'Voice input for composers.', Content: Settings },
} satisfies PluginRendererContribution
