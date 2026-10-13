import { useRef } from 'react'
import type { ComposerProps } from './composer-contract.js'
import { ComposerPromptSurface } from './composer-prompt-surface.js'
import { ComposerServicesContext } from './services.js'

export function Composer(props: ComposerProps) {
  const composerPanelRef = useRef<HTMLDivElement>(null)
  return (
    <ComposerServicesContext value={props.services}>
      <ComposerPromptSurface {...props} composerPanelRef={composerPanelRef} />
    </ComposerServicesContext>
  )
}
