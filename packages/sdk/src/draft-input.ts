import type {
  ComponentType,
  Dispatch,
  KeyboardEventHandler,
  ReactNode,
  RefObject,
  SetStateAction,
} from 'react'
import type { PluginRendererHost } from './plugins.js'

export type DraftInputScope = {
  host: PluginRendererHost
  activeView: string
  draftChatId: string | null
  directoryId: string
  conversationId: string | null
  setDraftValue: Dispatch<SetStateAction<string>>
  setErrorMessage: Dispatch<SetStateAction<string | null>>
}

export type DraftInputController = {
  cancelDictation: () => Promise<void>
  dictationActive: boolean
  dictationInterimText: string
  dictationMissingModel: boolean
  dictationSupported: boolean
  stopDictationAndFlush: () => Promise<void>
  toggleDictation: () => Promise<'started' | 'stopped' | 'setup-required' | 'unavailable'>
  hasDictationSession: () => boolean
}

export type DraftInputControlsProps = {
  host: PluginRendererHost
  dictationActive: boolean
  dictationMissingModel: boolean
  dictationSupported: boolean
  dictationTranscribing: boolean
  placement?: 'inline' | 'trailing'
  showDictationButton: boolean
  toggleDictation: DraftInputController['toggleDictation']
  onOpenSettingsView: (target?: import('./settings-navigation.js').SettingsOpenTarget) => void
}

export type DraftInputCommandProps = {
  host: PluginRendererHost
  composerPanelRef: RefObject<HTMLElement | null>
  inputLocked: boolean
  showDictationButton: boolean
  toggleDictation: DraftInputController['toggleDictation']
  hasDictationSession: DraftInputController['hasDictationSession']
  defaultDictationTarget: boolean
}

/** The optional capture owner must flush before submission and cancel on scope changes. */
export type DraftInputApi = {
  useDraftInput: (scope: DraftInputScope) => DraftInputController
  Controls: ComponentType<DraftInputControlsProps>
  useCommand: (props: DraftInputCommandProps) => void
  DraftInput: ComponentType<DraftInputProps>
}

export type DraftInputProps = DraftInputScope & {
  composerPanelRef: RefObject<HTMLElement | null>
  inputLocked: boolean
  onOpenSettingsView: DraftInputControlsProps['onOpenSettingsView']
  children: (input: {
    leadingAdornment: ReactNode
    onKeyDown: KeyboardEventHandler<HTMLTextAreaElement>
  }) => ReactNode
}
