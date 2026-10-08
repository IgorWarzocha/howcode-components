import { createContext, type ReactNode, useContext, useMemo } from 'react'

const InstalledPluginsContext = createContext<ReadonlySet<string>>(new Set())
export function InstalledPluginsProvider({
  names,
  children,
}: {
  names: readonly string[]
  children: ReactNode
}) {
  const installed = useMemo(() => new Set(names), [names])
  return <InstalledPluginsContext value={installed}>{children}</InstalledPluginsContext>
}
export function useInstalledPlugin(name: string) {
  return useContext(InstalledPluginsContext).has(name)
}
