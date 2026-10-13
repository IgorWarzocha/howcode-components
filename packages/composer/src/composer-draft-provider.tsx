import { createContext, type ReactNode, useContext, useLayoutEffect, useState } from 'react'
import { type ComposerDraftStore, createComposerDraftStore } from './composerDraftStore.js'

const ComposerDraftContext = createContext<ComposerDraftStore | null>(null)

export function ComposerDraftProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<ComposerDraftStore | null>(null)
  useLayoutEffect(() => {
    // React retires the previous generation's layout effects before activating this one.
    // Hydrate here, not during import/render, so its final flush is already visible.
    const activeStore = createComposerDraftStore()
    setStore(activeStore)
    return () => activeStore.destroy()
  }, [])
  return store ? <ComposerDraftContext value={store}>{children}</ComposerDraftContext> : null
}

export function useComposerDraftStore() {
  const store = useContext(ComposerDraftContext)
  if (!store) throw new Error('Composer draft Provider is unavailable.')
  return store
}
