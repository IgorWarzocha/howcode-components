import type {
  DraftInputCommandProps,
  DraftInputController,
  DraftInputControlsProps,
} from '@howaboua/howcode-sdk/draft-input'
import type { Dispatch, SetStateAction } from 'react'
import { useComposerServices } from './services.js'

const unavailable: DraftInputController = {
  cancelDictation: () => Promise.resolve(),
  dictationActive: false,
  dictationInterimText: '',
  dictationMissingModel: false,
  dictationSupported: false,
  stopDictationAndFlush: () => Promise.resolve(),
  toggleDictation: async () => 'unavailable',
  hasDictationSession: () => false,
}

export function useComposerDictation(scope: {
  activeView: string
  draftChatId: string | null
  directoryId: string
  conversationId: string | null
  setDraftValue: Dispatch<SetStateAction<string>>
  setErrorMessage: Dispatch<SetStateAction<string | null>>
}) {
  const { draftInput } = useComposerServices()
  // The shell remounts the editor when this admitted capability generation changes.
  const useDraftInput = draftInput
    ? draftInput.api.useDraftInput.bind(null, { ...scope, host: draftInput.host })
    : () => unavailable
  return useDraftInput()
}

export function ComposerDictationControls(props: Omit<DraftInputControlsProps, 'host'>) {
  const { draftInput } = useComposerServices()
  if (!draftInput) return null
  const Controls = draftInput.api.Controls
  return <Controls {...props} host={draftInput.host} />
}

export function useDictationCommand(props: Omit<DraftInputCommandProps, 'host'>) {
  const { draftInput } = useComposerServices()
  const useCommand = draftInput
    ? draftInput.api.useCommand.bind(null, { ...props, host: draftInput.host })
    : () => undefined
  useCommand()
}
