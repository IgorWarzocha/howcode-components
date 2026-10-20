import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button } from '@howaboua/howcode-sdk/ui/controls'
import { Comments } from './comment-settings.js'
import { Discovery } from './discovery-settings.js'
import { Roots } from './root-settings.js'
import { useConfiguration } from './settings-state.js'
import './awareness.css'

function Settings({ host }: { host: PluginRendererHost }) {
  const state = useConfiguration(host)
  return (
    <div className="awareness-settings" aria-busy={Boolean(state.pending)}>
      {state.error && <p role="alert">{state.error}</p>}
      {!(state.config || state.error) && <p role="status">Loading awareness settings…</p>}
      {!state.config && state.error && (
        <Button onClick={() => void state.refresh()}>Retry loading settings</Button>
      )}
      {state.pending && (
        <p role="status">
          {state.pending === 'discover'
            ? 'Discovering folders…'
            : state.pending === 'enrol'
              ? 'Enrolling workspace…'
              : state.pending === 'workspaces'
                ? 'Loading workspaces…'
                : 'Saving changes…'}
        </p>
      )}
      {state.config && (
        <>
          <Roots {...state} config={state.config} />
          <Discovery {...state} config={state.config} />
          <Comments {...state} config={state.config} />
        </>
      )}
    </div>
  )
}

export default {
  settings: {
    label: 'Workspace awareness',
    description: 'Chosen folders, discovery policies and workspace comments.',
    Content: Settings,
  },
} satisfies PluginRendererContribution
