import type {
  ComposerRendererApi,
  InboxComposerProps,
} from '@howaboua/howcode-sdk/composer-renderer'
import type { PluginRendererContribution } from '@howaboua/howcode-sdk/plugins'
import { Composer } from './composer.js'
import { ComposerDraftProvider } from './composer-draft-provider.js'
import { DesktopComposerStatusModelPicker } from './composer-model-picker.js'
import { InboxComposer as InboxEditor } from './inbox/inbox-composer.js'
import { QueuedPrompts } from './queued-prompts.js'
import { ComposerServicesContext } from './services.js'

function InboxComposer({ services, ...props }: InboxComposerProps) {
  return (
    <ComposerServicesContext value={services}>
      <InboxEditor {...props} />
    </ComposerServicesContext>
  )
}

const composer = {
  Composer,
  InboxComposer,
  QueuedPrompts,
  ModelPicker: DesktopComposerStatusModelPicker,
} satisfies ComposerRendererApi

export default { composer, Provider: ComposerDraftProvider } satisfies PluginRendererContribution
