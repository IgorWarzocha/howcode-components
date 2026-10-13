import { useLatestRef } from '@howaboua/howcode-sdk/hooks/useLatestRef'
import { type RefObject, useEffect } from 'react'

type DictationCommandTarget = {
  host: import('@howaboua/howcode-sdk/plugins').PluginRendererHost
  composerPanelRef: RefObject<HTMLElement | null>
  hasDictationSession: () => boolean
  defaultDictationTarget: boolean
  showDictationButton: boolean
  inputLocked: boolean
  toggleDictation: () => Promise<unknown>
}
const targets = new Set<RefObject<DictationCommandTarget>>()

function commandTarget() {
  const available = [...targets].filter(
    (target) => target.current.showDictationButton && !target.current.inputLocked,
  )
  return (
    available.find((target) => target.current.hasDictationSession()) ??
    available.find((target) =>
      target.current.composerPanelRef.current?.contains(document.activeElement),
    ) ??
    available.find((target) => target.current.defaultDictationTarget)
  )
}

export function useDictationCommand(input: DictationCommandTarget) {
  const target = useLatestRef(input)
  useEffect(() => {
    targets.add(target)
    return () => {
      targets.delete(target)
    }
  }, [target])
  const host = input.host
  useEffect(
    () =>
      host.subscribeCommand('dictation.toggle', (event) => {
        if (event.defaultPrevented || commandTarget() !== target) return
        event.preventDefault()
        void target.current.toggleDictation()
      }),
    [host, target],
  )
}
