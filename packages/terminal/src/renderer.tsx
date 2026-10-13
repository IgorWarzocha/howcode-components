import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import type {
  TerminalComposerControlProps,
  TerminalDrawerProps,
  TerminalPanelProps,
} from '@howaboua/howcode-sdk/terminal-renderer'
import * as Schema from 'effect/Schema'
import { type ReactNode, useMemo } from 'react'
import { TerminalEvent, TerminalSessionSnapshot } from './contracts.js'
import { terminalComponent } from './ui/component.js'
import { TerminalComposerControl } from './ui/contribution.js'
import { TerminalDrawerLayer } from './ui/drawer.js'
import { TerminalRendererProvider } from './ui/renderer-host.js'
import { TerminalPanel } from './ui/terminal-panel.js'
import './styles.css'

function Provider({ host, children }: { host: PluginRendererHost; children: ReactNode }) {
  const port = host.terminal
  const adapter = useMemo(() => {
    if (!port) return null
    const client = port.client
    return {
      enabled: host.enabled,
      subscribeCommand: host.subscribeCommand,
      subscribeTheme: port.subscribeTheme,
      openExternal: port.openExternal,
      client: {
        ...client,
        listDesktopTerminals: async () =>
          Schema.decodeUnknownPromise(Schema.mutable(Schema.Array(TerminalSessionSnapshot)))(
            await client.listDesktopTerminals(),
          ),
        openDesktopTerminal: async (request: Parameters<typeof client.openDesktopTerminal>[0]) =>
          Schema.decodeUnknownPromise(Schema.NullOr(TerminalSessionSnapshot))(
            await client.openDesktopTerminal(request),
          ),
        subscribeDesktopTerminal: (listener: (event: typeof TerminalEvent.Type) => void) =>
          client.subscribeDesktopTerminal((event) =>
            listener(Schema.decodeUnknownSync(TerminalEvent)(event)),
          ),
      },
    }
  }, [host.enabled, host.subscribeCommand, port])
  if (!adapter) return null
  return <TerminalRendererProvider host={adapter}>{children}</TerminalRendererProvider>
}

function Drawer({ host, ...props }: TerminalDrawerProps & { host: PluginRendererHost }) {
  return (
    <Provider host={host}>
      <TerminalDrawerLayer {...props} />
    </Provider>
  )
}
function Panel({ host, ...props }: TerminalPanelProps & { host: PluginRendererHost }) {
  return (
    <Provider host={host}>
      <TerminalPanel {...props} />
    </Provider>
  )
}
function ComposerControl({
  host,
  ...props
}: TerminalComposerControlProps & { host: PluginRendererHost }) {
  return (
    <Provider host={host}>
      <TerminalComposerControl {...props} />
    </Provider>
  )
}

export default {
  component: terminalComponent,
  TerminalDrawer: Drawer,
  TerminalPanel: Panel,
  TerminalComposerControl: ComposerControl,
} satisfies PluginRendererContribution
