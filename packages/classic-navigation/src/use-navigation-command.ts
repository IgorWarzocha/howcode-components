import { useLatestRef } from '@howaboua/howcode-sdk/hooks/useLatestRef'
import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useEffect } from 'react'

export function useNavigationCommand(host: PluginRendererHost, handler: (event: Event) => void) {
  const handlerRef = useLatestRef(handler)
  useEffect(
    () => host.subscribeCommand('sidebar.find', (event) => handlerRef.current(event)),
    [host, handlerRef],
  )
}
