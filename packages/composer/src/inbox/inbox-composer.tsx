import { InboxComposerSurface } from './inbox-composer-surface.js'
import type { InboxComposerHostProps, InboxComposerProps } from './inbox-composer-types.js'
import { useInboxComposerActions } from './useInboxComposerActions.js'
import { useInboxComposerAutocomplete } from './useInboxComposerAutocomplete.js'
import { useInboxComposerInput } from './useInboxComposerInput.js'
import { useInboxComposerOverlayState } from './useInboxComposerOverlayState.js'
import { useInboxReplyController } from './useInboxReplyController.js'

export function InboxComposer(hostProps: InboxComposerHostProps) {
  const reply = useInboxReplyController({
    isCompacting: hostProps.isCompacting,
    onAction: hostProps.onAction,
    onDismiss: hostProps.onDismiss,
    streamingBehavior: hostProps.appSettings.composerStreamingBehavior,
    chat: hostProps.chat,
  })
  const props: InboxComposerProps = { ...hostProps, reply }
  const overlay = useInboxComposerOverlayState()
  const input = useInboxComposerInput(props, overlay)
  const actions = useInboxComposerActions(props, input, overlay)
  const autocomplete = useInboxComposerAutocomplete(props, input, actions, overlay)

  return (
    <InboxComposerSurface
      actions={actions}
      autocomplete={autocomplete}
      input={input}
      overlay={overlay}
      props={props}
    />
  )
}
